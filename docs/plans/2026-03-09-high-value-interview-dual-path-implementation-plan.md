# High-Value Interview Dual-Path Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a dual-path interview system where Traditional mode remains as the baseline and Intelligent mode asks only high-value questions that improve outline quality, while frontend streaming is unified through AI SDK-compatible message/data parts.

**Architecture:** Keep a single `/api/interview` endpoint and introduce strategy-based orchestration (`traditional` vs `intelligent`) behind a shared stream contract. Move interview streaming to AI SDK-friendly message + data parts, while preserving existing domain state and adding intelligent policy state (signals, unknowns, QVS, decision logs).

**Tech Stack:** Next.js Route Handlers, Bun test runner, Zod, LangGraph, AI SDK (`ai`, `@ai-sdk/react`), Zustand.

---

### Task 1: Expand interview stream contract to AI SDK-friendly data parts

**Files:**
- Modify: `lib/ai/runtime/contracts.ts`
- Test: `lib/ai/runtime/contracts.test.ts`

**Step 1: Write the failing tests**

```ts
import { describe, expect, test } from "bun:test";
import { StreamEventSchema } from "./contracts";

describe("StreamEventSchema data parts", () => {
  test("accepts session.meta", () => {
    const parsed = StreamEventSchema.parse({
      type: "session.meta",
      data: { mode: "traditional", turnIndex: 1 },
    });
    expect(parsed.type).toBe("session.meta");
  });

  test("accepts decision.log", () => {
    const parsed = StreamEventSchema.parse({
      type: "decision.log",
      data: { decisionAtStake: "depth", qvs: 0.72, asked: true, reason: "highest impact" },
    });
    expect(parsed.type).toBe("decision.log");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test lib/ai/runtime/contracts.test.ts`
Expected: FAIL with union type mismatch for new `type` values.

**Step 3: Write minimal implementation**

```ts
const SessionMetaEvent = z.object({
  type: z.literal("session.meta"),
  data: z.object({ mode: z.enum(["traditional", "intelligent"]), turnIndex: z.number().int().nonnegative() }),
});

const DecisionLogEvent = z.object({
  type: z.literal("decision.log"),
  data: z.object({
    decisionAtStake: z.string(),
    qvs: z.number(),
    asked: z.boolean(),
    reason: z.string(),
  }),
});
```

**Step 4: Run test to verify it passes**

Run: `bun test lib/ai/runtime/contracts.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add lib/ai/runtime/contracts.ts lib/ai/runtime/contracts.test.ts
git commit -m "feat: extend interview stream contracts for structured data parts"
```

---

### Task 2: Add mode-aware interview request validation

**Files:**
- Modify: `lib/ai/validation.ts`
- Test: `app/api/interview/route.test.ts`

**Step 1: Write the failing tests**

```ts
test("accepts intelligent mode request", async () => {
  const body = {
    message: "我想学 LangGraph",
    mode: "intelligent",
    threadId: "t1",
  };
  // expect validator to accept and normalize
});

test("rejects invalid mode", async () => {
  const body = { message: "x", mode: "invalid" };
  // expect 400 INVALID_BODY
});
```

**Step 2: Run test to verify it fails**

Run: `bun test app/api/interview/route.test.ts`
Expected: FAIL because `mode`/`modeSwitchRequested` are not part of schema.

**Step 3: Write minimal implementation**

```ts
const InterviewModeSchema = z.enum(["traditional", "intelligent"]);

export const InterviewRequestSchema = z.object({
  message: z.string().min(1),
  threadId: z.string().optional(),
  courseId: z.string().nullable().optional(),
  idempotencyKey: z.string().optional(),
  mode: InterviewModeSchema.optional(),
  modeSwitchRequested: InterviewModeSchema.optional(),
});
```

**Step 4: Run test to verify it passes**

Run: `bun test app/api/interview/route.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add lib/ai/validation.ts app/api/interview/route.test.ts
git commit -m "feat: support mode-aware interview request validation"
```

---

### Task 3: Create interview orchestrator boundary (single API, dual strategy)

**Files:**
- Create: `lib/ai/runtime/interview/orchestrator.ts`
- Create: `lib/ai/runtime/interview/types.ts`
- Modify: `lib/ai/runtime/contracts.ts`
- Test: `lib/ai/runtime/interview/orchestrator.test.ts`

**Step 1: Write the failing tests**

```ts
describe("createInterviewOrchestrator", () => {
  test("routes traditional mode to traditional strategy", async () => {
    // mock strategies and assert selection
  });

  test("routes intelligent mode to intelligent strategy", async () => {
    // mock strategies and assert selection
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test lib/ai/runtime/interview/orchestrator.test.ts`
Expected: FAIL with missing module/file.

**Step 3: Write minimal implementation**

```ts
export type InterviewMode = "traditional" | "intelligent";

export interface InterviewStrategy {
  run(input: StrategyRunInput): AsyncGenerator<StreamEvent>;
}

export function createInterviewOrchestrator(deps: {
  traditional: InterviewStrategy;
  intelligent: InterviewStrategy;
}) {
  return {
    run(mode: InterviewMode, input: StrategyRunInput) {
      return mode === "intelligent" ? deps.intelligent.run(input) : deps.traditional.run(input);
    },
  };
}
```

**Step 4: Run test to verify it passes**

Run: `bun test lib/ai/runtime/interview/orchestrator.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add lib/ai/runtime/interview/orchestrator.ts lib/ai/runtime/interview/types.ts lib/ai/runtime/interview/orchestrator.test.ts
git commit -m "feat: add dual-mode interview orchestrator boundary"
```

---

### Task 4: Extract traditional strategy from current interview flow

**Files:**
- Create: `lib/ai/runtime/interview/strategies/traditionalStrategy.ts`
- Modify: `app/api/interview/route.ts`
- Test: `app/api/interview/route.test.ts`

**Step 1: Write the failing tests**

```ts
test("traditional mode preserves current profile update behavior", async () => {
  // send traditional request and assert state_update contains goal/background/outcome
});
```

**Step 2: Run test to verify it fails**

Run: `bun test app/api/interview/route.test.ts`
Expected: FAIL due to missing strategy extraction or different event emission path.

**Step 3: Write minimal implementation**

```ts
export function createTraditionalStrategy(ctx: TraditionalStrategyContext): InterviewStrategy {
  return {
    async *run(input) {
      // delegate to existing graph + formatter behavior
      // emit message/tool_result/state.patch/done
    },
  };
}
```

**Step 4: Run test to verify it passes**

Run: `bun test app/api/interview/route.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add app/api/interview/route.ts lib/ai/runtime/interview/strategies/traditionalStrategy.ts app/api/interview/route.test.ts
git commit -m "refactor: extract traditional interview strategy from route"
```

---

### Task 5: Implement intelligent policy kernel (QVS + anti-noise gates)

**Files:**
- Create: `lib/ai/runtime/interview/policy/intelligentState.ts`
- Create: `lib/ai/runtime/interview/policy/qvs.ts`
- Create: `lib/ai/runtime/interview/policy/critic.ts`
- Test: `lib/ai/runtime/interview/policy/qvs.test.ts`
- Test: `lib/ai/runtime/interview/policy/critic.test.ts`

**Step 1: Write the failing tests**

```ts
test("qvs ranks high-impact uncertain actionable unknown first", () => {
  const ranked = rankCandidates([/* candidates */]);
  expect(ranked[0].key).toBe("project_context");
});

test("critic rejects low-value question", () => {
  const result = evaluateCandidate({ impact: 0.1, uncertainty: 0.1, actionability: 0.1 });
  expect(result.allowed).toBe(false);
});
```

**Step 2: Run test to verify it fails**

Run: `bun test lib/ai/runtime/interview/policy/*.test.ts`
Expected: FAIL with missing policy modules.

**Step 3: Write minimal implementation**

```ts
export function computeQvs(input: {
  impact: number;
  uncertainty: number;
  actionability: number;
  userCost: number;
  redundancyPenalty: number;
}) {
  return input.impact * input.uncertainty * input.actionability - input.userCost - input.redundancyPenalty;
}

export function passesAntiNoiseGates(input: {
  changesOutlineDecision: boolean;
  inferableFromEvidence: boolean;
  isSemanticallyRedundant: boolean;
}) {
  if (!input.changesOutlineDecision) return { allowed: false, reason: "no_outline_delta" };
  if (input.inferableFromEvidence) return { allowed: false, reason: "inferable" };
  if (input.isSemanticallyRedundant) return { allowed: false, reason: "redundant" };
  return { allowed: true };
}
```

**Step 4: Run test to verify it passes**

Run: `bun test lib/ai/runtime/interview/policy/*.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add lib/ai/runtime/interview/policy/intelligentState.ts lib/ai/runtime/interview/policy/qvs.ts lib/ai/runtime/interview/policy/critic.ts lib/ai/runtime/interview/policy/qvs.test.ts lib/ai/runtime/interview/policy/critic.test.ts
git commit -m "feat: add intelligent interview policy scoring and anti-noise gates"
```

---

### Task 6: Add intelligent strategy runtime with explicit non-downgrade exits

**Files:**
- Create: `lib/ai/runtime/interview/strategies/intelligentStrategy.ts`
- Modify: `lib/ai/runtime/contracts.ts`
- Test: `lib/ai/runtime/interview/strategies/intelligentStrategy.test.ts`

**Step 1: Write the failing tests**

```ts
test("emits question.selected only when qvs threshold is met", async () => {
  // expect question.selected present
});

test("does not auto-downgrade to traditional when low gain persists", async () => {
  // expect warning/decision.log + outline.preview exit path, no mode change
});
```

**Step 2: Run test to verify it fails**

Run: `bun test lib/ai/runtime/interview/strategies/intelligentStrategy.test.ts`
Expected: FAIL due to missing strategy implementation.

**Step 3: Write minimal implementation**

```ts
export function createIntelligentStrategy(ctx: IntelligentStrategyContext): InterviewStrategy {
  return {
    async *run(input) {
      // aggregate evidence
      // rank unknowns
      // apply critic gate
      // emit question.selected or exit event
      // emit decision.log and state.patch
    },
  };
}
```

**Step 4: Run test to verify it passes**

Run: `bun test lib/ai/runtime/interview/strategies/intelligentStrategy.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add lib/ai/runtime/interview/strategies/intelligentStrategy.ts lib/ai/runtime/interview/strategies/intelligentStrategy.test.ts lib/ai/runtime/contracts.ts
git commit -m "feat: add intelligent interview strategy with confidence-first exits"
```

---

### Task 7: Refactor `/api/interview` route to orchestrator + unified stream mapping

**Files:**
- Modify: `app/api/interview/route.ts`
- Modify: `app/api/interview/route.test.ts`
- Create: `lib/ai/runtime/interview/streaming.ts`

**Step 1: Write the failing tests**

```ts
test("mode switch request applies on next turn", async () => {
  // first request includes modeSwitchRequested=intelligent
  // expect mode.switch event with effectiveFromTurn = current + 1
});

test("returns unified structured events in stream", async () => {
  // assert session.meta/state.patch/decision.log are serializable and valid
});
```

**Step 2: Run test to verify it fails**

Run: `bun test app/api/interview/route.test.ts`
Expected: FAIL due to route still using old direct graph streaming path.

**Step 3: Write minimal implementation**

```ts
const orchestrator = createInterviewOrchestrator({ traditional, intelligent });
const stream = orchestrator.run(mode, strategyInput);
for await (const event of stream) {
  const safeEvent = StreamEventSchema.parse(event);
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(safeEvent)}\n\n`));
}
```

**Step 4: Run test to verify it passes**

Run: `bun test app/api/interview/route.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add app/api/interview/route.ts app/api/interview/route.test.ts lib/ai/runtime/interview/streaming.ts
git commit -m "refactor: route interview requests through dual-mode orchestrator"
```

---

### Task 8: Migrate frontend interview hook to AI SDK message management

**Files:**
- Modify: `hooks/useInterview.ts`
- Modify: `hooks/streamEnvelope.ts`
- Test: `hooks/streamEnvelope.test.ts`

**Step 1: Write the failing tests**

```ts
test("parses structured data parts for state.patch and decision.log", () => {
  // feed serialized event lines and assert parsed envelope
});

test("ignores duplicate eventId", () => {
  // same event twice should apply once
});
```

**Step 2: Run test to verify it fails**

Run: `bun test hooks/streamEnvelope.test.ts`
Expected: FAIL due to old event shape and no dedupe semantics.

**Step 3: Write minimal implementation**

```ts
// in useInterview.ts
// adopt AI SDK message state management and feed structured data parts to zustand updates

// in streamEnvelope.ts
export function parseSseLine(line: string) {
  // parse JSON event with `type` and optional `eventId`
  // enforce dedupe by eventId
}
```

**Step 4: Run test to verify it passes**

Run: `bun test hooks/streamEnvelope.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add hooks/useInterview.ts hooks/streamEnvelope.ts hooks/streamEnvelope.test.ts
git commit -m "feat: migrate interview frontend stream handling to AI SDK-friendly contract"
```

---

### Task 9: End-to-end regression checks for both modes

**Files:**
- Modify: `app/api/interview/route.test.ts`
- Modify: `hooks/useInterview.ts` (if test-only IDs/flags needed)

**Step 1: Write the failing tests**

```ts
test("traditional mode emits profile state patch", async () => {
  // assert profile fields present in state.patch
});

test("intelligent mode emits decision log before question", async () => {
  // assert decision.log then question.selected ordering
});
```

**Step 2: Run test to verify it fails**

Run: `bun test app/api/interview/route.test.ts`
Expected: FAIL until both mode streams satisfy new contract.

**Step 3: Write minimal implementation fixes**

```ts
// ensure event ordering in strategies:
// 1) session.meta
// 2) decision.log
// 3) question.selected or outline.preview
// 4) state.patch
```

**Step 4: Run test to verify it passes**

Run: `bun test app/api/interview/route.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add app/api/interview/route.test.ts app/api/interview/route.ts lib/ai/runtime/interview/strategies/*.ts
git commit -m "test: add dual-mode interview stream regression coverage"
```

---

### Task 10: Final verification and cleanup

**Files:**
- Modify: any touched files from previous tasks (only if lint/type fixes are needed)

**Step 1: Run focused tests**

Run:
- `bun test lib/ai/runtime/contracts.test.ts`
- `bun test lib/ai/runtime/interview`
- `bun test app/api/interview/route.test.ts`
- `bun test hooks/streamEnvelope.test.ts`

Expected: all PASS

**Step 2: Run static checks**

Run:
- `bun run typecheck`
- `bun run lint`

Expected: 0 errors

**Step 3: Address any failures minimally**

```ts
// only minimal DRY/YAGNI-safe fixes required to satisfy checks
```

**Step 4: Re-run verification**

Run:
- `bun run typecheck`
- `bun run lint`

Expected: PASS

**Step 5: Commit final stabilization**

```bash
git add app/api/interview/route.ts hooks/useInterview.ts lib/ai/runtime/contracts.ts lib/ai/runtime/interview/
git commit -m "chore: stabilize dual-path interview runtime and ai-sdk streaming integration"
```
