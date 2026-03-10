/**
 * Interview API - LangGraph 版本
 *
 * 2026 架构：
 * 1. 使用 LangGraph StateGraph 替代 AI SDK ToolLoopAgent
 * 2. 支持 PostgreSQL 检查点持久化
 * 3. 流式输出
 */

import { type NextRequest, NextResponse } from "next/server";
import { db, idempotencyKeys } from "@/db";
import type { InterviewToolContext } from "@/lib/ai/langgraph/interview/tools";
import { StreamEventSchema } from "@/lib/ai/runtime/contracts";
import { createInterviewOrchestrator } from "@/lib/ai/runtime/interview/orchestrator";
import { createIntelligentStrategy } from "@/lib/ai/runtime/interview/strategies/intelligentStrategy";
import { createTraditionalStrategy } from "@/lib/ai/runtime/interview/strategies/traditionalStrategy";
import type { InterviewMode } from "@/lib/ai/runtime/interview/types";
import { InterviewRequestSchema } from "@/lib/ai/validation";
import { APIError, handleError } from "@/lib/api";
import { auth } from "@/lib/auth";
import { insertAuditLog } from "@/lib/course/repositories/auditLogRepository";
import { resolveInterviewState } from "@/lib/course/resolveInterviewState";

export const runtime = "nodejs";
export const maxDuration = 300;

// ============================================
// Main Handler
// ============================================

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      throw new APIError("请先登录", 401, "UNAUTHORIZED");
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new APIError("无效的 JSON", 400, "INVALID_JSON");
    }

    // 验证请求
    const {
      message,
      threadId,
      courseId: inputCourseId,
      idempotencyKey,
      mode,
      modeSwitchRequested,
    } = validateRequest(body);

    // ============================================
    // 获取或创建课程，读取 profile
    // ============================================
    const { courseId, profile } = await resolveInterviewState(userId, inputCourseId, message);

    await insertAuditLog({
      sessionId: courseId,
      stage: "intake",
      triggerReason: "interview_request",
      result: "success",
      startedAt: new Date(startTime),
      finishedAt: new Date(),
    });

    if (idempotencyKey) {
      const inserted = await registerIdempotencyKey({
        key: idempotencyKey,
        sessionId: courseId,
        stage: "plan",
        target: threadId,
      });

      if (!inserted) {
        throw new APIError("重复请求", 409, "DUPLICATE_REQUEST");
      }
    }

    // ============================================
    // 创建 Interview Runtime Orchestrator
    // ============================================
    const ctx: InterviewToolContext = {
      userId,
      courseId,
    };

    const orchestrator = createInterviewOrchestrator({
      traditional: createTraditionalStrategy(ctx),
      intelligent: createIntelligentStrategy(),
    });

    const selectedMode: InterviewMode = mode ?? "traditional";

    // ============================================
    // 流式执行
    // ============================================
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          if (modeSwitchRequested) {
            const modeSwitchEvent = StreamEventSchema.parse({
              type: "mode.switch",
              data: {
                requested: modeSwitchRequested,
                effectiveFromTurn: 2,
              },
            });
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(modeSwitchEvent)}\n\n`));
          }

          const runtimeStream = orchestrator.run(selectedMode, {
            message,
            threadId,
            courseId,
            userId,
            profile: {
              goal: profile?.goal ?? null,
              background: profile?.background ?? null,
              outcome: profile?.outcome ?? null,
            },
            modeSwitchRequested,
          });

          for await (const event of runtimeStream) {
            const safeEvent = StreamEventSchema.parse(event);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(safeEvent)}\n\n`));
          }

          const doneEvent = StreamEventSchema.parse({ type: "done" });
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(doneEvent)}\n\n`));
          controller.close();
        } catch (error) {
          console.error("[Interview] Stream error:", error);
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          const errorEvent = StreamEventSchema.parse({
            type: "error",
            data: { message: errorMessage },
          });
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorEvent)}\n\n`));
          controller.close();
        }
      },
    });

    const durationMs = Date.now() - startTime;
    console.log("[Interview]", { durationMs, courseId, threadId });

    const response = new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Connection: "keep-alive",
        "X-Course-Id": courseId,
      },
    });

    return response;
  } catch (error) {
    return handleError(error);
  }
}

// ============================================
// Helpers
// ============================================

function validateRequest(body: unknown): {
  message: string;
  threadId: string;
  courseId: string | null;
  idempotencyKey?: string;
  mode: InterviewMode;
  modeSwitchRequested?: InterviewMode;
} {
  const parsed = InterviewRequestSchema.safeParse(body);

  if (!parsed.success) {
    throw new APIError("无效的请求体", 400, "INVALID_BODY");
  }

  return {
    message: parsed.data.message.trim(),
    threadId: parsed.data.threadId ?? crypto.randomUUID(),
    courseId: parsed.data.courseId ?? null,
    idempotencyKey: parsed.data.idempotencyKey,
    mode: parsed.data.mode ?? "traditional",
    modeSwitchRequested: parsed.data.modeSwitchRequested,
  };
}

async function registerIdempotencyKey(input: {
  key: string;
  sessionId: string;
  stage: "plan";
  target: string;
}) {
  try {
    await db.insert(idempotencyKeys).values({
      key: input.key,
      sessionId: input.sessionId,
      stage: input.stage,
      target: input.target,
    });
    return true;
  } catch {
    return false;
  }
}

// ============================================
// Health Check
// ============================================

export async function GET() {
  return NextResponse.json({
    status: "ok",
    engine: "langgraph",
    timestamp: new Date().toISOString(),
  });
}
