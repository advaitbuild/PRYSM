# PRYSM backup and recovery

## Create a backup

1. Sign in to the PRYSM account you want to back up.
2. Open **Settings → Backup & recovery**.
3. Select **Download backup**.
4. Store the JSON file in a private location you control. Keep more than one dated copy.

The export contains the signed-in account ID, workspace data (tasks, projects, notes, expenses, focus sessions, monthly and category budgets, recurring expense schedules, goals and habits), and saved payment-method labels and metadata. It does not contain your password, Supabase session token, or bank/card credentials.

## Restore a backup

1. Sign in to the same PRYSM account that created the backup.
2. Open **Settings → Backup & recovery**.
3. Select **Restore backup** and choose the JSON file.
4. Review the confirmation before proceeding.
5. Refresh PRYSM after the success message.

Restore is restricted to the same account ID. It replaces the workspace payload with the selected backup and merges saved payment methods by their IDs. It does not delete current payment methods. Keep a fresh backup before restoring because the workspace payload is replaced.

## Recommended routine

- Download a backup weekly if you actively use PRYSM.
- Download another copy before major changes or data cleanup.
- Keep at least two dated copies in a private, access-controlled location.
- Periodically verify that a backup file can be selected and parsed; do not test restoration on your only copy.

## Important limitations

This is a user-controlled export/restore workflow, not an automatic server-side backup service. It does not create point-in-time Supabase database snapshots or restore authentication accounts. Availability and retention of managed database backups depend on the Supabase plan. Do not treat this file as a substitute for a provider-managed disaster-recovery plan.
