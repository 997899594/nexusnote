/**
 * Interview API - LangGraph + AI SDK 版本
 *
 * 2026 架构：
 * 1. 后端：LangGraph StateGraph（复杂编排）
 * 2. 输出：AI SDK UIMessageStream 格式
 * 3. 前端：AI SDK useChat 消费
 */

import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { nanoid } from "nanoid";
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
    // 流式执行 - 使用 AI SDK UIMessageStream
    // ============================================
    const stream = createUIMessageStream({
      async execute({ writer }) {
        try {
          const messageId = nanoid();

          // 发送模式切换事件（如果有）
          if (modeSwitchRequested) {
            writer.write({
              type: "data-interview",
              data: {
                type: "mode.switch",
                data: {
                  requested: modeSwitchRequested,
                  effectiveFromTurn: 2,
                },
              },
            });
          }

          // 运行 LangGraph orchestrator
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

          // 转换 LangGraph 事件为 AI SDK 格式
          for await (const event of runtimeStream) {
            const safeEvent = StreamEventSchema.parse(event);

            // 消息事件 - 转换为 text chunk
            if (safeEvent.type === "message" && safeEvent.data.role === "assistant") {
              writer.write({
                type: "text-delta",
                delta: safeEvent.data.content,
                id: messageId,
              });
            }
            // 其他事件 - 作为自定义 data 发送
            else {
              writer.write({
                type: "data-interview",
                data: safeEvent,
              });
            }
          }

          // 发送完成事件
          writer.write({
            type: "data-interview",
            data: { type: "done" },
          });
        } catch (error) {
          console.error("[Interview] Stream error:", error);
          const errorMessage = error instanceof Error ? error.message : "Unknown error";

          // 发送错误事件
          writer.write({
            type: "data-interview",
            data: {
              type: "error",
              data: { message: errorMessage },
            },
          });

          throw error;
        }
      },
    });

    const durationMs = Date.now() - startTime;
    console.log("[Interview]", { durationMs, courseId, threadId });

    // 返回 AI SDK 格式的响应
    return createUIMessageStreamResponse({
      stream,
      headers: {
        "X-Course-Id": courseId,
      },
    });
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
    console.error("[Interview] Validation error:", parsed.error);
    throw new APIError("无效的请求体", 400, "INVALID_BODY");
  }

  // AI SDK v6 标准格式: { role, parts: [{ type: 'text', text: string }] }
  const messages = parsed.data.messages as Array<{
    role: string;
    parts: Array<{ type: string; text?: string }>;
  }>;

  const lastUserMessage = messages.findLast((m) => m.role === "user");

  if (!lastUserMessage?.parts) {
    throw new APIError("未找到用户消息", 400, "NO_USER_MESSAGE");
  }

  // 从 parts 中提取所有 text 类型的内容
  const messageText = lastUserMessage.parts
    .filter((part) => part.type === "text" && part.text)
    .map((part) => part.text)
    .join(" ");

  if (!messageText.trim()) {
    throw new APIError("消息内容为空", 400, "EMPTY_MESSAGE");
  }

  return {
    message: messageText.trim(),
    threadId: parsed.data.threadId ?? parsed.data.id ?? crypto.randomUUID(),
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
