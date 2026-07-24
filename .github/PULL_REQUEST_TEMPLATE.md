## Summary

<!-- What does this PR do, and why? Link to the relevant blueprint section if applicable. -->

## Scope

- [ ] `apps/web` (Next.js)
- [ ] `services/rag-engine` (FastAPI)
- [ ] `packages/shared-types`
- [ ] `infra/` (docker-compose, Supabase migrations)
- [ ] Docs / other

## Changes

<!-- Bullet list of the key changes. -->

-

## Testing

<!-- How was this verified? Include commands run and their results. -->

- [ ] `npm run lint` / `npm run typecheck` (web + shared-types)
- [ ] `npm test` (web) — Jest/RTL
- [ ] `ruff check .` / `pytest` (rag-engine)
- [ ] Manually verified against local Supabase (`supabase start`) + Redis (`docker compose -f infra/docker-compose.yml up -d`)

## Screenshots / recordings

<!-- If this touches UI, attach before/after screenshots or a short clip. -->

## Checklist

- [ ] Conventional Commit message(s)
- [ ] No secrets committed (`.env*` files, API keys, service role keys)
- [ ] New env vars added to `.env.example` if applicable
- [ ] Supabase schema changes are a new migration file (never edit an applied migration in place)
- [ ] Linked issue / roadmap item (if any)
