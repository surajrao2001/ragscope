-- RAG Workbench — initial schema
-- See RAG_Workbench_Blueprint.md, section 6 ("Database Schema") for the
-- design rationale. Users are managed by Supabase Auth (auth.users) and
-- are not duplicated here.

create extension if not exists vector;

create table documents (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    title         text not null,
    source_type   text not null check (source_type in ('pdf', 'txt', 'md', 'url')),
    storage_path  text not null,
    status        text not null default 'processing' check (status in ('processing','ready','failed')),
    created_at    timestamptz not null default now()
);

create table document_chunks (
    id            uuid primary key default gen_random_uuid(),
    document_id   uuid not null references documents(id) on delete cascade,
    chunk_index   int not null,
    content       text not null,
    token_count   int not null,
    embedding     vector(1536) not null,
    created_at    timestamptz not null default now()
);
create index on document_chunks using ivfflat (embedding vector_cosine_ops);

create table queries (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    document_id   uuid references documents(id) on delete set null,
    prompt        text not null,
    created_at    timestamptz not null default now()
);

-- Powers the pipeline visualizer replay and the observability/debug view
create table query_pipeline_events (
    id            uuid primary key default gen_random_uuid(),
    query_id      uuid not null references queries(id) on delete cascade,
    stage         text not null check (stage in ('embed','retrieve','assemble_context','generate','done','error')),
    status        text not null check (status in ('pending','active','success','error')),
    payload       jsonb,
    latency_ms    int,
    created_at    timestamptz not null default now()
);

-- Row-Level Security: every table scoped to auth.uid() = user_id
alter table documents enable row level security;
alter table queries enable row level security;
create policy "own documents" on documents for all using (auth.uid() = user_id);
create policy "own queries" on queries for all using (auth.uid() = user_id);
