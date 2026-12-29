import { NextRequest, NextResponse } from "next/server";
import { googleConnectionsClient } from "@/lib/supabase/admin";
import { backupIdsToPrune } from "@/lib/backup-retention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Scheduled automatic workspace backup (daily Vercel cron, see
 * vercel.json). Snapshots every user's workspace into
 * workspace_backups — the same table the DB trigger and Settings
 * restore already use — skipping users backed up in the last 20h,
 * keeping daily points for 7 days plus weekly copies for 12 weeks. Service-role only; backups are
 * never exposed publicly. Requires CRON_SECRET in Vercel env:
 * Vercel sends it as `Authorization: Bearer <CRON_SECRET>`.
 * Without the secret this route refuses to run (fail closed).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 501 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = await googleConnectionsClient();
  const { data: workspaces, error } = await admin
    .from("workspace_state").select("user_id,payload");
  if (error) {
    return NextResponse.json({ error: "Could not list workspaces." }, { status: 500 });
  }

  const cutoff = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString();
  let created = 0;
  let skipped = 0;
  for (const ws of workspaces ?? []) {
    if (!ws.payload || JSON.stringify(ws.payload).length > 2 * 1024 * 1024) { skipped += 1; continue; }
    const { data: recent } = await admin.from("workspace_backups")
      .select("id").eq("user_id", ws.user_id).gt("created_at", cutoff).limit(1);
    if (recent && recent.length > 0) { skipped += 1; continue; }
    const { data: methods } = await admin.from("payment_methods")
      .select("id,kind,name,bank_name,linked_account_id,last4,active,created_at,updated_at")
      .eq("owner_id", ws.user_id).order("created_at", { ascending: true });
    const { error: insertError } = await admin.from("workspace_backups").insert({
      user_id: ws.user_id, payload: ws.payload, payment_methods: methods ?? [],
    });
    if (insertError) { skipped += 1; continue; }
    created += 1;
    // Retention: daily for 7 days, then one weekly copy to 12 weeks.
    const { data: rows } = await admin.from("workspace_backups")
      .select("id,created_at").eq("user_id", ws.user_id)
      .order("created_at", { ascending: false }).range(0, 300);
    const prune = backupIdsToPrune(rows ?? []);
    if (prune.length > 0) {
      await admin.from("workspace_backups").delete()
        .eq("user_id", ws.user_id).in("id", prune);
    }
  }

  return NextResponse.json({ created, skipped, users: workspaces?.length ?? 0 });
}
