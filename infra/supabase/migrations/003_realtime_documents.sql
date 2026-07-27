-- Enable Supabase Realtime for `documents` so status flips
-- (`processing` -> `ready`/`failed`) push live to the dashboard instead of
-- relying solely on polling (blueprint §10, §21;
-- apps/web/lib/documents/useDocumentsRealtime.ts).
--
-- Row-Level Security already scopes every row to its owner (the
-- "own documents" policy in 001_initial.sql); Supabase Realtime evaluates
-- that same policy against the subscriber's JWT before delivering a
-- `postgres_changes` event, so no additional policy is needed here --
-- adding the table to the `supabase_realtime` publication is the only
-- step this migration needs.
--
-- NOTE: on a hosted Supabase project this can also be toggled via
-- Database -> Replication -> supabase_realtime -> documents in the
-- dashboard; running the SQL below has the same effect. The guard makes
-- it safe to re-run if the table has already been added (plain
-- `alter publication ... add table ...` errors on a duplicate member).
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'documents'
  ) then
    alter publication supabase_realtime add table documents;
  end if;
end $$;
