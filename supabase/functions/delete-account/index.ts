import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1";

// CORS is restricted to the PRYSM app origin (plus local dev). The Origin is
// only reflected back when it is on the allowlist; anything else gets no
// Access-Control-Allow-Origin header and the browser blocks the response.
const ALLOWED_ORIGINS = new Set([
  "https://yprysm.vercel.app",
  "http://localhost:3000",
]);

let corsHeaders: Record<string, string> = {};

function corsHeadersFor(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin") ?? "";
  return {
    ...(ALLOWED_ORIGINS.has(origin)
      ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" }
      : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function collectUserFiles(
  admin: ReturnType<typeof createClient>,
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const files: string[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, {
      limit: 100,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error("Could not inspect private document storage.");
    const folders: string[] = [];
    for (const item of data ?? []) {
      const path = prefix ? prefix + "/" + item.name : item.name;
      if (item.id === null) folders.push(path);
      else files.push(path);
    }
    // Subfolders are independent list calls — walk them in parallel
    // instead of one sequential recursion per folder.
    const nested = await Promise.all(folders.map((folder) => collectUserFiles(admin, bucket, folder)));
    for (const group of nested) files.push(...group);
    if (!data || data.length < 100) break;
    offset += 100;
  }
  return files;
}

const attempts = new Map<string, number[]>();
function rateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (attempts.get(key) ?? []).filter((at) => now - at < windowMs);
  if (hits.length >= limit) { attempts.set(key, hits); return true; }
  hits.push(now); attempts.set(key, hits);
  return false;
}

Deno.serve(async (request) => {
  corsHeaders = corsHeadersFor(request);
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in again before deleting your account." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Account deletion is not configured on the server." }, 503);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (rateLimited("ip:" + ip, 10, 15 * 60 * 1000)) return json({ error: "Too many attempts. Wait a few minutes and try again." }, 429);
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const user = userData.user;
  if (userError || !user) return json({ error: "Your session could not be verified. Sign in again." }, 401);

  let body: { confirmationName?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "A valid confirmation is required." }, 400);
  }
  const metadataName = user.user_metadata?.full_name ?? user.user_metadata?.name;
  const accountName = typeof metadataName === "string" && metadataName.trim()
    ? metadataName.trim()
    : (user.email ?? "");
  if (typeof body.confirmationName !== "string" || body.confirmationName !== accountName) {
    return json({ error: "The account name did not match. No data was deleted." }, 400);
  }
  if (rateLimited("user:" + user.id, 3, 15 * 60 * 1000)) {
    return json({ error: "Too many attempts. Wait a few minutes and try again." }, 429);
  }
  // Re-authentication: a stolen session alone cannot delete the account.
  // Google-only accounts have no password: require a sign-in from the last 10 minutes.
  const hasPassword = (user.identities ?? []).some((identity) => identity.provider === "email");
  if (!hasPassword) {
    const signedInAt = Date.parse(user.last_sign_in_at ?? "");
    if (!Number.isFinite(signedInAt) || Date.now() - signedInAt > 10 * 60 * 1000) {
      return json({ error: "Sign out, sign in with Google again, then delete within 10 minutes. No data was deleted." }, 403);
    }
  } else if (typeof body.password !== "string" || !body.password || !user.email) {
    return json({ error: "Enter your password to confirm. No data was deleted." }, 400);
  }
  if (hasPassword) {
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!anonKey) return json({ error: "Account deletion is not configured on the server." }, 503);
    const verifier = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: verified, error: verifyError } = await verifier.auth.signInWithPassword({ email: user.email!, password: body.password as string });
    if (verifyError || verified.user?.id !== user.id) {
      return json({ error: "Password did not match. No data was deleted." }, 403);
    }
  }

  try {
    // Revoke every refresh-token session before removing account data.
    const { error: revokeError } = await admin.auth.admin.signOut(token);
    if (revokeError) throw new Error("Active account sessions could not be revoked.");

    const bucket = "prysm-private-documents";
    const files = await collectUserFiles(admin, bucket, user.id);
    const fileChunks: string[][] = [];
    for (let index = 0; index < files.length; index += 100) fileChunks.push(files.slice(index, index + 100));
    const fileResults = await Promise.all(fileChunks.map((chunk) => admin.storage.from(bucket).remove(chunk)));
    if (fileResults.some(({ error }) => error)) throw new Error("Private document files could not be removed.");

    // Chat attachments live under <conversation>/<user>/... (older files
    // directly under <conversation>/). Remove everything this user sent.
    const chatBucket = "chat-files";
    const chatRoots = await collectUserFiles(admin, chatBucket, "");
    const ownChatFiles = chatRoots.filter((path) => path.split("/")[1] === user.id);
    const chatChunks: string[][] = [];
    for (let index = 0; index < ownChatFiles.length; index += 100) chatChunks.push(ownChatFiles.slice(index, index + 100));
    const chatResults = await Promise.all(chatChunks.map((chunk) => admin.storage.from(chatBucket).remove(chunk)));
    if (chatResults.some(({ error }) => error)) throw new Error("Chat files could not be removed.");

    const ownedTables = [
      ["workspace_backups", "user_id"],
      ["workspace_state", "user_id"],
      ["payment_methods", "owner_id"],
      ["integration_connections", "owner_id"],
      ["google_connections", "user_id"],
      ["expenses", "owner_id"],
      ["notes", "owner_id"],
      ["tasks", "owner_id"],
      ["projects", "owner_id"],
      ["workspaces", "owner_id"],
    ] as const;
    // Independent tables — delete in parallel, not 10 sequential calls.
    const deleteResults = await Promise.all(
      ownedTables.map(([table, column]) => admin.from(table).delete().eq(column, user.id)),
    );
    if (deleteResults.some(({ error }) => error)) throw new Error("Some workspace data could not be removed.");

    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) throw new Error("The PRYSM sign-in account could not be deleted.");
    return json({ success: true });
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : "Account deletion failed. No further action was taken.",
    }, 500);
  }
});
