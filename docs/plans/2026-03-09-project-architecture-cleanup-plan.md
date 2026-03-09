# 项目架构整理与清理（结构优先） Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在不做过度功能扩展的前提下，完成 interview/course 相关主链路的分层收敛、重复实现清理和目录边界统一。

**Architecture:** 采用“先结构后行为”的三段式：先统一契约与入口（不改行为），再替换调用并最小修正行为，最后删除重复实现并做验证。依赖方向固定为 `app -> runtime/langgraph -> course -> db`，前端 `hooks/components` 仅消费协议。

**Tech Stack:** Next.js App Router, TypeScript, Bun, LangGraph, Drizzle ORM, Zod, Biome

---

### Task 1: 收敛 SSE 协议契约（单一事实来源）

**Files:**
- Modify: `lib/ai/runtime/contracts.ts`
- Modify: `hooks/streamEnvelope.ts`
- Test: `hooks/streamEnvelope.test.ts`

**Step 1: Write the failing test**

在 `hooks/streamEnvelope.test.ts` 增加“非法 type 返回 null”的测试（先失败，锁定行为）。

```ts
import { describe, expect, test } from "bun:test";
import { parseSseLine } from "./streamEnvelope";

describe("parseSseLine", () => {
  test("returns null for unknown type", () => {
    const event = parseSseLine('data: {"type":"unknown","data":{}}');
    expect(event).toBeNull();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test hooks/streamEnvelope.test.ts`
Expected: FAIL（当前实现只检查 `type` 字段存在，不校验枚举值）

**Step 3: Write minimal implementation**

在 `hooks/streamEnvelope.ts` 使用与后端一致的事件类型白名单。

```ts
const ALLOWED_TYPES = new Set([
  "message",
  "tool_call",
  "tool_result",
  "state_update",
  "done",
  "error",
  "interrupt",
] as const);

export function parseSseLine(line: string): StreamEnvelopeEvent | null {
  if (!line.startsWith("data:")) return null;
  const json = line.slice(5).trim();
  if (!json) return null;

  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || !("type" in parsed)) return null;
    const type = (parsed as { type?: unknown }).type;
    if (typeof type !== "string" || !ALLOWED_TYPES.has(type as never)) return null;
    return parsed as StreamEnvelopeEvent;
  } catch {
    return null;
  }
}
```

**Step 4: Run test to verify it passes**

Run: `bun test hooks/streamEnvelope.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add hooks/streamEnvelope.ts hooks/streamEnvelope.test.ts lib/ai/runtime/contracts.ts
git commit -m "refactor(interview): align frontend SSE parsing with runtime event contract"
```

---

### Task 2: 抽离 interview route 的领域与持久化职责

**Files:**
- Create: `lib/course/resolveInterviewState.ts`
- Modify: `app/api/interview/route.ts`
- Test: `app/api/interview/route.test.ts`

**Step 1: Write the failing test**

在 `app/api/interview/route.test.ts` 新增解析测试，验证 `courseId` 缺失时不会报错（先失败或未覆盖）。

```ts
import { describe, expect, test } from "bun:test";
import { InterviewRequestSchema } from "@/lib/ai/validation";

describe("InterviewRequestSchema", () => {
  test("accepts request without courseId", () => {
    const parsed = InterviewRequestSchema.parse({ message: "hello", threadId: "t-1" });
    expect(parsed.courseId ?? null).toBeNull();
  });
});
```

**Step 2: Run test to verify baseline**

Run: `bun test app/api/interview/route.test.ts`
Expected: PASS 或暴露当前覆盖不足（无失败也可进入下一步，目标是先锁定契约）

**Step 3: Write minimal implementation**

创建 `lib/course/resolveInterviewState.ts`，搬移 `route.ts` 中 `resolveInterviewState` 的数据库逻辑；`route.ts` 仅调用该函数。

```ts
// lib/course/resolveInterviewState.ts
import { courseSessions, db } from "@/db";
import type { InterviewProfile } from "@/db/schema";

export async function resolveInterviewState(input: {
  userId: string;
  inputCourseId: string | null;
  message: string;
}): Promise<{ courseId: string; profile: InterviewProfile | null }> {
  const { userId, inputCourseId, message } = input;

  if (inputCourseId) {
    const existing = await db.query.courseSessions.findFirst({
      where: (c, { eq, and }) => and(eq(c.id, inputCourseId), eq(c.userId, userId)),
    });
    if (existing) {
      return { courseId: existing.id, profile: (existing.interviewProfile as InterviewProfile | null) ?? null };
    }
  }

  const initialProfile: InterviewProfile = {
    goal: message.slice(0, 200),
    background: "none",
    outcome: null,
  };

  const [newCourse] = await db.insert(courseSessions).values({
    userId,
    title: message.slice(0, 100) || "新课程",
    interviewProfile: initialProfile,
    interviewStatus: "interviewing",
    status: "idle",
  }).returning();

  return { courseId: newCourse.id, profile: initialProfile };
}
```

`app/api/interview/route.ts` 删除本地 `resolveInterviewState` 实现并改为 import 调用。

**Step 4: Run tests and typecheck**

Run:
- `bun test app/api/interview/route.test.ts`
- `bun run typecheck`

Expected: PASS + no type errors

**Step 5: Commit**

```bash
git add app/api/interview/route.ts app/api/interview/route.test.ts lib/course/resolveInterviewState.ts
git commit -m "refactor(course): move interview state resolution out of route layer"
```

---

### Task 3: 合并重复 hook，保留单一主入口

**Files:**
- Modify: `hooks/useInterview.ts`
- Modify: `hooks/useLangGraphChat.ts`
- Modify: `app/interview/page.tsx`
- Test: `hooks/streamEnvelope.test.ts`

**Step 1: Write the failing test**

为 `parseSseLine` 增加 `interrupt` 事件解析样例，确保主 hook 未来可扩展但不分叉。

```ts
test("parses interrupt event", () => {
  const event = parseSseLine('data: {"type":"interrupt","data":{"node":"confirm"}}');
  expect(event?.type).toBe("interrupt");
});
```

**Step 2: Run test to verify baseline**

Run: `bun test hooks/streamEnvelope.test.ts`
Expected: PASS（如果失败先修复）

**Step 3: Write minimal implementation**

策略：`useInterview` 作为唯一业务 hook；`useLangGraphChat` 变为薄适配或标记内部弃用，避免双实现并行。

```ts
// hooks/useLangGraphChat.ts
// 最小兼容：内部复用 useInterview（不要重复维护 SSE 循环）
import { useInterview } from "./useInterview";

export function useLangGraphChat() {
  const interview = useInterview();
  return {
    messages: interview.messages.map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content })),
    sendMessage: async (content: string) => interview.sendMessage({ text: content }),
    status: interview.isLoading ? "streaming" : "idle",
    isLoading: interview.isLoading,
    currentNode: null,
    interruptData: null,
    resume: async () => {},
    threadId: interview.sessionId,
  };
}
```

并保证 `app/interview/page.tsx` 只依赖 `useInterview`（当前已是）。

**Step 4: Run typecheck and focused tests**

Run:
- `bun run typecheck`
- `bun test hooks/streamEnvelope.test.ts`

Expected: PASS

**Step 5: Commit**

```bash
git add hooks/useInterview.ts hooks/useLangGraphChat.ts app/interview/page.tsx hooks/streamEnvelope.test.ts
git commit -m "refactor(hooks): keep single interview hook path and thin langgraph adapter"
```

---

### Task 4: 统一 current-course 数据访问边界

**Files:**
- Modify: `db/current-course-repo.ts`
- Modify: `db/current-course-repo.test.ts`
- Modify: `lib/course/repositories/currentPlanRepository.ts`

**Step 1: Write the failing test**

在 `db/current-course-repo.test.ts` 添加 chapter key 约束测试（避免重复实现分散）。

```ts
import { describe, expect, test } from "bun:test";
import { buildChapterKey } from "./current-course-repo";

describe("buildChapterKey", () => {
  test("builds stable key by session and chapterOrder", () => {
    expect(buildChapterKey("s-1", 2)).toBe("s-1#2");
  });
});
```

**Step 2: Run test to verify baseline**

Run: `bun test db/current-course-repo.test.ts`
Expected: PASS 或暴露命名/导出问题

**Step 3: Write minimal implementation**

将 `currentPlanRepository.ts` 与 `current-course-repo.ts` 的职责切开：
- `db/current-course-repo.ts` 仅放“repo 级通用键/查询助手”
- `lib/course/repositories/currentPlanRepository.ts` 保持 course 领域写操作

如出现重复 helper，删除其中一个并统一 import。

```ts
// lib/course/repositories/currentPlanRepository.ts
import { buildChapterKey } from "@/db/current-course-repo";
// 使用统一 key 构建方式，不再在本文件重写相同逻辑
```

**Step 4: Run tests and typecheck**

Run:
- `bun test db/current-course-repo.test.ts`
- `bun run typecheck`

Expected: PASS

**Step 5: Commit**

```bash
git add db/current-course-repo.ts db/current-course-repo.test.ts lib/course/repositories/currentPlanRepository.ts
git commit -m "refactor(course): consolidate current-course repository boundaries"
```

---

### Task 5: 清理 route 中可下沉的辅助逻辑并完成回归验证

**Files:**
- Modify: `app/api/interview/route.ts`
- Modify: `lib/ai/validation.ts`
- Modify: `hooks/useInterview.ts`
- Test: `app/api/interview/route.test.ts`
- Test: `hooks/streamEnvelope.test.ts`

**Step 1: Write the failing test**

在 `app/api/interview/route.test.ts` 添加 idempotencyKey 为空字符串时的校验行为测试（边界更清晰）。

```ts
test("rejects empty idempotencyKey", () => {
  const parsed = InterviewRequestSchema.safeParse({
    message: "hi",
    threadId: "t-1",
    idempotencyKey: "",
  });
  expect(parsed.success).toBe(false);
});
```

**Step 2: Run test to verify it fails (if schema too loose)**

Run: `bun test app/api/interview/route.test.ts`
Expected: FAIL（若当前未限制空字符串）或 PASS（若已限制）

**Step 3: Write minimal implementation**

- `lib/ai/validation.ts` 只保留跨层通用 schema
- route 专有解析逻辑（如 header 映射、idempotency 注入）留在 `route.ts`
- `hooks/useInterview.ts` 仅消费 envelope，不推导后端业务状态

示例（validation 约束）：

```ts
export const InterviewRequestSchema = z.object({
  message: z.string().trim().min(1),
  threadId: z.string().trim().min(1).optional(),
  courseId: z.string().trim().min(1).nullable().optional(),
  idempotencyKey: z.string().trim().min(1).optional(),
});
```

**Step 4: Run full verification commands**

Run:
- `bun test app/api/interview/route.test.ts`
- `bun test hooks/streamEnvelope.test.ts`
- `bun run typecheck`
- `bun run lint`

Expected:
- tests PASS
- typecheck PASS
- lint PASS（或只剩既有历史问题，不新增）

**Step 5: Commit**

```bash
git add app/api/interview/route.ts app/api/interview/route.test.ts lib/ai/validation.ts hooks/useInterview.ts hooks/streamEnvelope.test.ts
git commit -m "refactor(interview): enforce route boundaries and finalize cleanup verification"
```

---

### Task 6: 收尾删除与结构验证（无功能新增）

**Files:**
- Modify/Delete: `hooks/useLangGraphChat.ts`（若已无外部使用可删除）
- Modify: `docs/plans/2026-03-09-project-architecture-cleanup-design.md`（可选：记录最终偏差）

**Step 1: Write the failing guard check**

先检查引用，确保删除不破坏编译。

Run: `bun run typecheck`
Expected: PASS（作为删除前基线）

**Step 2: Remove dead/duplicate code minimally**

- 若 `useLangGraphChat` 无调用点：删除文件
- 若仍需兼容：保留薄适配并加 TODO（不再承载主逻辑）

**Step 3: Re-run verification**

Run:
- `bun run typecheck`
- `bun test app/api/interview/route.test.ts`
- `bun test hooks/streamEnvelope.test.ts`

Expected: all PASS

**Step 4: Final architecture smoke test**

手动验证：
- 打开 `/interview`
- 发送首条消息
- 观察是否收到流式 assistant 文本
- 完成访谈后是否出现大纲面板

Expected: 主链路正常、无前端崩溃

**Step 5: Commit**

```bash
git add hooks/useLangGraphChat.ts docs/plans/2026-03-09-project-architecture-cleanup-design.md
git commit -m "chore(cleanup): remove duplicate interview hook path and finalize architecture cleanup"
```

---

## Global Execution Rules (必须遵守)

1. **TDD first**：每个任务先补/改测试，再改实现。
2. **Small commits**：每个任务一个提交，提交信息聚焦“why”。
3. **YAGNI**：不额外引入 feature flag、兼容层级联或新抽象。
4. **Single source of truth**：SSE 契约、领域规则、repo helper 各自单点定义。
5. **Verification before claims**：未运行命令不得声称“完成/通过”。
