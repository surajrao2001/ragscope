-- Document storage bucket + RLS policies (blueprint §10, §13).
-- Uploaded documents live in the private `documents` bucket, keyed as
-- `{user_id}/{document_id}/{filename}` (see apps/web/lib/documents/constants.ts).
-- Ownership is enforced purely from the first path segment, so no separate
-- lookup table is needed -- mirrors the `auth.uid() = user_id` policy
-- already used on the `documents`/`queries` tables in 001_initial.sql.

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

-- NOTE: RLS is already enabled on storage.objects by Supabase itself, and on
-- hosted projects the SQL editor role doesn't own that table, so an explicit
-- `alter table storage.objects enable row level security;` fails with
-- "42501: must be owner of table objects". Policies below are sufficient.

create policy "own document objects select"
    on storage.objects for select
    using (
        bucket_id = 'documents'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

create policy "own document objects insert"
    on storage.objects for insert
    with check (
        bucket_id = 'documents'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

create policy "own document objects delete"
    on storage.objects for delete
    using (
        bucket_id = 'documents'
        and (storage.foldername(name))[1] = auth.uid()::text
    );
