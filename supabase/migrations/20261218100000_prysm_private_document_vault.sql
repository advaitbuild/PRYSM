insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'prysm-private-documents',
  'prysm-private-documents',
  false,
  6291456,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'PRYSM document vault upload own files'
  ) then
    create policy "PRYSM document vault upload own files"
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'prysm-private-documents'
        and (storage.foldername(name))[1] = (select auth.uid())::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'PRYSM document vault read own files'
  ) then
    create policy "PRYSM document vault read own files"
      on storage.objects for select to authenticated
      using (
        bucket_id = 'prysm-private-documents'
        and owner_id = (select auth.uid())::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'PRYSM document vault delete own files'
  ) then
    create policy "PRYSM document vault delete own files"
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'prysm-private-documents'
        and owner_id = (select auth.uid())::text
      );
  end if;
end
$$;
