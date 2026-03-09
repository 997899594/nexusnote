# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Snapshot

NexusNote is an AI-native knowledge management app built on Next.js App Router. Core capabilities combine:
- Streaming AI chat and tool-calling workflows
- Interview flow powered by LangGraph state machines
- Real-time collaborative editing via Yjs + PartyKit
- RAG/vector retrieval on PostgreSQL + pgvector

Primary stack: Next.js 16, React 19, AI SDK v6, LangGraph, Drizzle ORM, PostgreSQL, Redis, Bun.

## Development Commands

Use **bun** as the package manager.

```bash
# App lifecycle
bun dev
bun run build
bun run lint
bun run lint --write
bun run typecheck

# Database (Drizzle)
bun run db:push
bun run db:generate
bun run db:studio

# Collaboration server (PartyKit)
bunx partykit dev
```

### Tests

- There is currently **no automated test runner configured** in `package.json`.
- Single-test command is therefore **not available yet** in this repository state.

## Environment & Build Behavior

- Env parsing is centralized in `config/env.ts` with Zod validation.
- Build-time env validation is bypassed when either is set:
  - `SKIP_ENV_VALIDATION=true`
  - `NEXT_PHASE=phase-production-build`
- `env` is a server-side proxy; client-side access to server env vars is intentionally warned/blocked.

Local service defaults used in docs/config:
- Web app: `http://localhost:3000`
- PostgreSQL: `localhost:5433`
- Redis: `localhost:6380`

## Architecture (Big Picture)

### 1) App Layering (Next.js App Router)

- **Server Components**: data fetching + initial render
- **Client Components**: interaction/state/UI behavior
- **Route Handlers**: API endpoints and streaming responses
- **Server Actions**: non-streaming mutations where applicable

### 2) AI Request Flows

There are two major AI paths:

1. **General Chat** → `app/api/chat/route.ts`
   - Validates auth/request/rate-limit
   - Builds personalization context (persona + user context)
   - Selects agent from `lib/ai/agents/*`
   - Streams response via AI SDK helpers in `lib/ai/core/*`

2. **Interview Flow** → `app/api/interview/route.ts`
   - Uses LangGraph state machine in `lib/ai/langgraph/interview/*`
   - Streams SSE events for message/tool/state updates
   - Persists/derives interview state via DB-backed session data

### 3) Collaboration Flow

- PartyKit server entry: `party/server.ts`
- Yjs sync handled via `y-partykit` (`onConnect` with snapshot persistence)
- Editor collaboration UI lives under `components/editor/*` and related Tiptap config.

### 4) Data & Retrieval Backbone

- Drizzle schema in `db/schema.ts`, exports via `db/index.ts`
- Vector fields rely on embedding dimensions from env (`EMBEDDING_DIMENSIONS`, default 4000)
- RAG/tooling code lives under `lib/rag/*` and `lib/ai/tools/rag/*`

### 5) Personalization & Personas

- Persona and user-context prompt composition is wired through:
  - `lib/ai/personalization.ts`
  - `lib/ai/personas/*`
  - related style/emotion/context modules in `lib/*`

## High-Value Entry Points

Start here when making non-trivial changes:
- `app/api/chat/route.ts`
- `app/api/interview/route.ts`
- `lib/ai/core/index.ts`
- `lib/ai/agents/index.ts`
- `lib/ai/langgraph/interview/graph.ts`
- `config/env.ts`
- `db/schema.ts`
- `party/server.ts`

## Repository Reality Checks

- `README.md` contains some historical/legacy wording (for example package manager/collaboration details) that may not match current runtime code; prefer `package.json`, `config/env.ts`, and active route/server files as source of truth.
- Package management in current codebase workflow is Bun.
