# OSS Finder

A bilingual (Arabic/English, RTL-aware) web app to discover, evaluate, and locally install open-source GitHub projects from a natural-language goal.

## Architecture

Pnpm monorepo with three artifacts:
- `artifacts/finder` (web, React+Vite, mounted at `/`) — UI: search, repo detail, installs list, live install terminal
- `artifacts/api-server` (Node/Express, mounted at `/api`) — GitHub search, AI ranking, install runner, SSE log stream
- `artifacts/mockup-sandbox` (design canvas, internal)

Shared libs:
- `lib/api-spec` — OpenAPI 3.1 source-of-truth, generates client + Zod via orval
- `lib/api-client-react` — generated React Query hooks (do not edit by hand)
- `lib/api-zod` — generated Zod request/response validators
- `lib/db` — Drizzle ORM, schema in `src/schema/installations.ts` (`searches`, `installations` tables)

## Backend flow

- `POST /api/search`: queries GitHub `/search/repositories`, computes a heuristic health score, asks `gpt-5-mini` (via Replit AI proxy env vars) to score relevance + give a one-line verdict per candidate, blends scores, persists to `searches` table.
- `POST /api/installs`: creates `installations` row, fires background runner: `git clone --depth 1`, detect project type (node/pnpm/yarn, python, rust, go, makefile), run install steps, optionally auto-run.
- `POST /api/installs/:id/run`: spawns the project's dev/start command on a random port; sets `runUrl`.
- `GET /api/installs/:id/stream`: SSE with `log` / `status` / `end` events; in-memory pub/sub plus replay from buffered events.
- All install processes managed in `artifacts/api-server/src/lib/installer.ts` with in-memory child-process map; install logs persisted to DB (truncated to 200KB).

## AI integration

OpenAI via Replit AI Integrations proxy (`AI_INTEGRATIONS_OPENAI_BASE_URL`, `AI_INTEGRATIONS_OPENAI_API_KEY`). Client constructed in `artifacts/api-server/src/lib/openai-client.ts`. Falls back to heuristic-only ranking if env vars missing.

## Frontend

- `wouter` for routing, `framer-motion` for stagger entrance, `react-markdown + remark-gfm` for READMEs.
- Design: dark "discovery console" theme, primary green (`hsl(142 76% 50%)`), accent purple, JetBrains Mono for code/labels. Custom `terminal-output` and `prose-terminal` styles in `index.css`.
- Language switching: auto-detect Arabic chars in goal input, manual EN/AR toggle in header. `dir` attribute set on `<html>`.
- Live terminal page uses native `EventSource` against `/api/installs/:id/stream` (SSE not supported by orval-generated hooks).

## Conventions

- Always import API hooks from `@workspace/api-client-react`; pass `queryKey: getXxxQueryKey(...)` when overriding `query` options (orval's generated hooks require it).
- Add new endpoints by editing `lib/api-spec/openapi.yaml`, then `pnpm --filter @workspace/api-spec run codegen`.
- DB schema changes: edit `lib/db/src/schema/*`, then `pnpm --filter @workspace/db run push`.
