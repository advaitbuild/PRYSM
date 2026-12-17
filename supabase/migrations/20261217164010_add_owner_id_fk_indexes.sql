-- Cover owner_id foreign keys and common per-user filters.
-- These indexes do not change row contents or access policies.
create index if not exists expenses_owner_id_idx on public.expenses (owner_id);
create index if not exists notes_owner_id_idx on public.notes (owner_id);
create index if not exists projects_owner_id_idx on public.projects (owner_id);
create index if not exists tasks_owner_id_idx on public.tasks (owner_id);
create index if not exists workspaces_owner_id_idx on public.workspaces (owner_id);
