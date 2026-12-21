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
    for (const item of data ?? []) {
      const path = prefix ? prefix + "/" + item.name : item.name;
      if (item.id === null) files.push(...await collectUserFiles(admin, bucket, path));
      else files.push(path);
    }
    if (!data || data.length < 100) break;
    offset += 100;
  }
  return files;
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
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const user = userData.user;
  if (userError || !user) return json({ error: "Your session could not be verified. Sign in again." }, 401);

  let body: { confirmationName?: unknown };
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

  try {
    // Revoke every refresh-token session before removing account data.
    const { error: revokeError } = await admin.auth.admin.signOut(token);
    if (revokeError) throw new Error("Active account sessions could not be revoked.");

    const bucket = "prysm-private-documents";
    const files = await collectUserFiles(admin, bucket, user.id);
    for (let index = 0; index < files.length; index += 100) {
      const { error } = await admin.storage.from(bucket).remove(files.slice(index, index + 100));
      if (error) throw new Error("Private document files could not be removed.");
    }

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
    for (const [table, column] of ownedTables) {
      const { error } = await admin.from(table).delete().eq(column, user.id);
      if (error) throw new Error("Some workspace data could not be removed.");
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) throw new Error("The PRYSM sign-in account could not be deleted.");
    return json({ success: true });
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : "Account deletion failed. No further action was taken.",
    }, 500);
  }
});
