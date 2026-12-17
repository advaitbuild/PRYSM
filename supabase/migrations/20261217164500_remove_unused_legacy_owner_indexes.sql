-- The legacy tables are empty and are not used by the current PRYSM client.
-- Avoid maintaining five unused indexes; add them if these tables become active.
drop index if exists public.expenses_owner_id_idx;
drop index if exists public.notes_owner_id_idx;
drop index if exists public.projects_owner_id_idx;
drop index if exists public.tasks_owner_id_idx;
drop index if exists public.workspaces_owner_id_idx;
