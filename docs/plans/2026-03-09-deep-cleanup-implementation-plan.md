# Deep Cleanup Single-Path Hard-Cutover Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Convert the repository to a single-path architecture by removing duplicate/compatibility paths and converging on one runtime flow per capability.

**Architecture:** Execute destructive cleanup top-down: API entry contracts → orchestration graphs/runtime → repository/data paths → frontend hooks/state → quality convergence. No compatibility shims, no dual-path fallbacks, no speculative abstractions. Every step must pass verification gates before proceeding.

**Tech Stack:** Next.js App Router, TypeScript, Bun, LangGraph, Drizzle ORM, Biome, Zod

---

### Task 1: Lock verification baseline before destructive cleanup

**Files:**
- Modify: `docs/plans/verification/deep-cleanup-baseline.md` (create if missing)
- Verify: `package.json` scripts (`lint`, `typecheck`)

**Step 1: Record current verification commands**

```md
- bun run typecheck
- bunx biome check . --max-diagnostics=200 --diagnostic-level=error
- bun run lint
```

**Step 2: Run typecheck baseline**

Run: `bun run typecheck`
Expected: command exits 0

**Step 3: Run lint-error baseline**

Run: `bunx biome check . --max-diagnostics=200 --diagnostic-level=error`
Expected: capture current error count (target is 0)

**Step 4: Run full lint baseline**

Run: `bun run lint`
Expected: warning list captured for later convergence

**Step 5: Commit**

```bash
git add docs/plans/verification/deep-cleanup-baseline.md
git commit -m "chore: record deep-cleanup verification baseline"
```

---

### Task 2: Hard-cut API entry contracts to one shape

**Files:**
- Modify: `app/api/interview/route.ts`
- Modify: `app/api/chat/route.ts`
- Modify: `app/api/chat-sessions/generate-titles/route.ts`
- Test: `app/api/interview/route.test.ts`

**Step 1: Write failing test for canonical request contract**

```ts
import { describe, expect, test } from "bun:test";
import { InterviewRequestSchema } from "@/lib/ai/validation";

describe("canonical interview contract", () => {
  test("rejects legacy or blank payload fields", () => {
    const parsed = InterviewRequestSchema.safeParse({ message: "   " });
    expect(parsed.success).toBe(false);
  });
});
```

**Step 2: Run test to verify it fails if contract regresses**

Run: `bun test app/api/interview/route.test.ts`
Expected: FAIL when contract is broken; PASS after enforcement

**Step 3: Remove unused/legacy API path parameters**

```ts
// before
export const POST = withOptionalAuth(async (_request, { userId }) => {

// after (single-path, no dead parameter)
export const POST = withOptionalAuth(async () => {
```

**Step 4: Re-run focused API tests**

Run: `bun test app/api/interview/route.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add app/api/interview/route.ts app/api/chat/route.ts app/api/chat-sessions/generate-titles/route.ts app/api/interview/route.test.ts
git commit -m "refactor(api): hard-cut routes to canonical request paths"
```

---

### Task 3: Collapse interview orchestration to one runtime path

**Files:**
- Modify: `lib/ai/langgraph/interview/graph.ts`
- Modify: `lib/ai/langgraph/interview/nodes/tools.ts`
- Modify: `lib/ai/langgraph/interview/state.ts`
- Test: `lib/ai/langgraph/interview/graph.test.ts`

**Step 1: Write failing test for canonical routing behavior**

```ts
test("routes complete profile to ready_to_outline", () => {
  const route = routeBasedOnProfile({ goal: "x", background: "beginner", outcome: "y", outline: null, messages: [], interviewStatus: "collecting" } as any);
  expect(route).toBe("ready_to_outline");
});
```

**Step 2: Run test to verify fail-on-regression behavior**

Run: `bun test lib/ai/langgraph/interview/graph.test.ts`
Expected: PASS when single-path routing is correct; FAIL if parallel branch leaks back

**Step 3: Remove parallel/compat branching in graph and node glue**

```ts
// keep one transition and one tool-result emission path
// delete duplicate branch logic and redundant event formats
```

**Step 4: Re-run interview graph tests**

Run: `bun test lib/ai/langgraph/interview/graph.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add lib/ai/langgraph/interview/graph.ts lib/ai/langgraph/interview/nodes/tools.ts lib/ai/langgraph/interview/state.ts lib/ai/langgraph/interview/graph.test.ts
git commit -m "refactor(interview): unify orchestration into single runtime path"
```

---

### Task 4: Collapse course author graph to one chapter-generation path

**Files:**
- Modify: `lib/ai/langgraph/course/author/graph.ts`
- Modify: `lib/ai/langgraph/course/author/nodes/generateChapter.ts`
- Modify: `lib/ai/langgraph/course/author/state.ts`
- Test: `lib/ai/langgraph/course/author/graph.test.ts`

**Step 1: Write failing test for retry semantics on canonical state**

```ts
test("retries only failed chapters below max attempts", () => {
  expect(shouldRetryChapter({ status: "failed", attempts: 1, maxAttempts: 3 })).toBe(true);
});
```

**Step 2: Run test to verify behavior guard**

Run: `bun test lib/ai/langgraph/course/author/graph.test.ts`
Expected: PASS on correct single-path retry logic

**Step 3: Remove side branches in generation orchestration**

```ts
// keep one chapter generation pipeline
// delete alternate branch/state shape not used by mainline
```

**Step 4: Re-run course author tests**

Run: `bun test lib/ai/langgraph/course/author/graph.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add lib/ai/langgraph/course/author/graph.ts lib/ai/langgraph/course/author/nodes/generateChapter.ts lib/ai/langgraph/course/author/state.ts lib/ai/langgraph/course/author/graph.test.ts
git commit -m "refactor(course-author): hard-cut to single chapter generation path"
```

---

### Task 5: Hard-cut repository layer to one intent-one path

**Files:**
- Modify: `lib/course/repositories/currentPlanRepository.ts`
- Modify: `db/current-course-repo.ts`
- Test: `db/current-course-repo.test.ts`
- Test: `lib/course/repositories/currentPlanRepository.test.ts`

**Step 1: Write failing test for chapter order canonicalization**

```ts
test("sorts chapters by chapterOrder ascending", () => {
  const result = normalizeChapterOrders([{ chapterOrder: 2, title: "B" }, { chapterOrder: 1, title: "A" }]);
  expect(result.map((x: { chapterOrder: number }) => x.chapterOrder)).toEqual([1, 2]);
});
```

**Step 2: Run test to verify guard**

Run: `bun test db/current-course-repo.test.ts`
Expected: PASS

**Step 3: Remove overlapping repository responsibilities**

```ts
// keep one read/write path for current plan/chapter/lesson
// remove duplicated repository functions with same business intent
```

**Step 4: Re-run repository tests**

Run: `bun test db/current-course-repo.test.ts lib/course/repositories/currentPlanRepository.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add lib/course/repositories/currentPlanRepository.ts db/current-course-repo.ts db/current-course-repo.test.ts lib/course/repositories/currentPlanRepository.test.ts
git commit -m "refactor(repo): consolidate course plan repository paths"
```

---

### Task 6: Hard-cut frontend interview state to one hook pipeline

**Files:**
- Modify: `hooks/useInterview.ts`
- Modify: `hooks/streamEnvelope.ts`
- Test: `hooks/streamEnvelope.test.ts`
- Modify: `app/interview/page.tsx`
- Modify: `components/chat/tool-result/ToolResultRenderer.tsx`
- Modify: `components/chat/ChatMessage.tsx`

**Step 1: Write failing test for canonical SSE envelope parsing**

```ts
test("rejects non-canonical event type", () => {
  expect(parseSseLine("data: {\"type\":\"legacy_event\"}")).toBeNull();
});
```

**Step 2: Run test to verify parser gate**

Run: `bun test hooks/streamEnvelope.test.ts`
Expected: PASS only for allowed canonical event types

**Step 3: Remove compatibility hook API surface**

```ts
// remove addToolOutput compatibility no-op from useInterview return shape
// remove downstream prop plumbing for addToolOutput
```

**Step 4: Re-run focused hook/parser tests**

Run: `bun test hooks/streamEnvelope.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add hooks/useInterview.ts hooks/streamEnvelope.ts hooks/streamEnvelope.test.ts app/interview/page.tsx components/chat/tool-result/ToolResultRenderer.tsx components/chat/ChatMessage.tsx
git commit -m "refactor(interview-ui): remove compat hook path and keep canonical stream pipeline"
```

---

### Task 7: Quality convergence without adding abstractions

**Files:**
- Modify: `components/chat/PersonaSelector.tsx`
- Modify: `components/profile/SkillGraphSkeleton.tsx`
- Modify: `app/profile/page.tsx`
- Modify: `app/profile/profile-client.tsx`
- Modify: `app/interview/page.tsx`
- Modify: `app/learn/[id]/LearnClient.tsx`
- Modify: `app/learn/[id]/components/LearnEditor.tsx`
- Modify: `app/learn/[id]/components/LearnSidebar.tsx`
- Modify: `components/common/MarkdownRenderer.server.tsx`

**Step 1: Add/adjust minimal failing checks for unsafe rendering/a11y hotspots**

```ts
// keep this as lint-driven task; no new test framework required
// enforce button type, keyboard semantics, svg titles, remove unused symbols
```

**Step 2: Run lint to capture warning set**

Run: `bun run lint`
Expected: warnings listed before fixes

**Step 3: Apply minimal direct fixes (no refactor wrappers)**

```tsx
<button type="button" ... />
<svg aria-hidden="true" ... />
// remove unused imports/params/variables
```

**Step 4: Re-run lint and typecheck**

Run: `bun run lint && bun run typecheck`
Expected: lint warnings significantly reduced; typecheck passes

**Step 5: Commit**

```bash
git add components/chat/PersonaSelector.tsx components/profile/SkillGraphSkeleton.tsx app/profile/page.tsx app/profile/profile-client.tsx app/interview/page.tsx app/learn/[id]/LearnClient.tsx app/learn/[id]/components/LearnEditor.tsx app/learn/[id]/components/LearnSidebar.tsx components/common/MarkdownRenderer.server.tsx
git commit -m "chore(quality): converge lint and accessibility after hard cutover"
```

---

### Task 8: Final architecture verification and cleanup ledger

**Files:**
- Modify: `docs/plans/verification/deep-cleanup-final.md`
- Modify: `docs/plans/2026-03-09-deep-cleanup-design.md` (append completion notes)

**Step 1: Re-run final mandatory gates**

Run: `bun run typecheck`
Expected: exit 0

**Step 2: Re-run lint error gate**

Run: `bunx biome check . --max-diagnostics=200 --diagnostic-level=error`
Expected: 0 errors

**Step 3: Re-run full lint for warning profile**

Run: `bun run lint`
Expected: warning profile documented and reduced

**Step 4: Write final verification report**

```md
- Commands run
- Exact outputs summary
- Removed multi-path surfaces
- Remaining warnings (if any) with rationale
```

**Step 5: Commit**

```bash
git add docs/plans/verification/deep-cleanup-final.md docs/plans/2026-03-09-deep-cleanup-design.md
git commit -m "docs: record final verification for deep cleanup hard-cutover"
```
