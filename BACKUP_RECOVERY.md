# PRYSM backup and recovery

## Automatic cloud restore points

PRYSM now creates a private cloud restore point before the first workspace change after a 24-hour interval. The snapshot captures the previous workspace payload and that account's payment-method metadata.

- Retains up to 30 restore points per account.
- Each automatic snapshot is skipped when the previous workspace payload is larger than 2 MB.
- Restore points are stored in the private `workspace_backups` table with row-level security. A signed-in user can read, create and delete only their own restore points.
- Open **Settings → Backup & recovery → Automatic cloud restore points** to review history, create a restore point immediately, restore one, or delete an old point.
- Restore replaces the workspace payload and merges payment methods by ID; it does not delete current payment methods.

Automatic snapshots are triggered by workspace changes. If the workspace is unchanged, no new snapshot is created. The 24-hour interval limits database growth on the free tier.

## Create a downloadable backup

1. Sign in to the PRYSM account you want to back up.
2. Open **Settings → Backup & recovery**.
3. Select **Download backup**.
4. Store the JSON file in a private location you control. Keep more than one dated copy.

The export contains the signed-in account ID, workspace data (tasks, projects, notes, expenses, focus sessions, budgets, recurring expenses, goals, habits, productivity planning, finance planning, travel plans, notification state and document metadata), and saved payment-method labels and metadata. It does not contain your password, Supabase session token, bank/card credentials, or Document Vault file binaries.

## Restore a downloadable backup or cloud restore point

1. Sign in to the same PRYSM account that created the backup.
2. Open **Settings → Backup & recovery**.
3. Select **Restore backup** for a JSON export, or **Restore** beside a cloud restore point.
4. Review the confirmation before proceeding.
5. Refresh PRYSM after the success message.

Restore is restricted to the same account ID. It replaces the workspace payload and merges saved payment methods by their IDs. It does not delete current payment methods. Keep a fresh backup before restoring because the workspace payload is replaced.

## Document Vault files

Document metadata is included in workspace backups. The actual files remain in the private `prysm-private-documents` Storage bucket and are not copied into JSON exports or database restore points. The bucket is private, limits individual files to 6 MB, and applies per-user upload, read and delete policies. Opening a file uses a short-lived signed link. Deleting a restore point does not delete the original Document Vault file.

## Recommended routine

- Let automatic cloud restore points run; create a manual restore point before major changes or data cleanup.
- Download a backup periodically and keep at least two dated copies in a private, access-controlled location.
- Periodically verify that a downloaded backup can be selected and parsed; do not test restoration on your only copy.

## Important limitations

These restore points cover PRYSM workspace payload and payment-method metadata, not full point-in-time Supabase database snapshots, authentication accounts, or Storage file binaries. Automatic retention is capped at 30 points and skips workspace payloads over 2 MB. Managed database backup availability and retention still depend on the Supabase plan. This workflow does not replace a provider-managed disaster-recovery plan.
