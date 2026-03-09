/**
 * Interview API - LangGraph 版本
 *
 * 2026 架构：
 * 1. 使用 LangGraph StateGraph 替代 AI SDK ToolLoopAgent
 * 2. 支持 PostgreSQL 检查点持久化
 * 3. 流式输出
 */

import { HumanMessage } from "@langchain/core/messages";
import { type NextRequest, NextResponse } from "next/server";
import { db, idempotencyKeys } from "@/db";
import { createInterviewGraph, type InterviewState } from "@/lib/ai/langgraph/interview";
import type { InterviewToolContext } from "@/lib/ai/langgraph/interview/tools";
import { StreamEventSchema } from "@/lib/ai/runtime/contracts";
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
    const { message, threadId, courseId: inputCourseId, idempotencyKey } = validateRequest(body);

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
    // 创建 LangGraph
    // ============================================
    const ctx: InterviewToolContext = {
      userId,
      courseId,
    };

    const graph = createInterviewGraph(ctx);

    // 准备初始状态
    const initialState: Partial<InterviewState> = {
      goal: profile?.goal ?? null,
      background: profile?.background ?? null,
      outcome: profile?.outcome ?? null,
      messages: [new HumanMessage(message)],
      outline: null,
      interviewStatus: "collecting",
    };

    // 配置
    const config = {
      configurable: {
        thread_id: threadId,
      },
    };

    // ============================================
    // 流式执行
    // ============================================
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const graphStream = await graph.stream(initialState, {
            ...config,
            streamMode: "values",
          });

          for await (const event of graphStream) {
            // 转换事件格式
            const formattedEvents = formatStreamEvent(event);
            for (const formatted of formattedEvents) {
              const safeEvent = StreamEventSchema.parse(formatted);
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(safeEvent)}\n\n`));
            }
          }

          // 发送完成事件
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

/**
 * 格式化流式事件
 *
 * 将 LangGraph 事件转换为前端期望的格式
 */
function formatStreamEvent(event: unknown): Array<{ type: string; data: unknown }> {
  const results: Array<{ type: string; data: unknown }> = [];

  if (!event || typeof event !== "object") {
    return results;
  }

  const state = event as Partial<InterviewState>;
  const messages = state.messages || [];
  const lastMessage = messages[messages.length - 1];

  if (!lastMessage) {
    return results;
  }

  // AI 消息
  if (lastMessage._getType() === "ai") {
    const aiMessage = lastMessage as any;

    // 发送文本内容
    if (aiMessage.content) {
      results.push({
        type: "message",
        data: {
          role: "assistant",
          content: aiMessage.content,
        },
      });
    }

    // 发送工具调用
    if (aiMessage.tool_calls && aiMessage.tool_calls.length > 0) {
      for (const toolCall of aiMessage.tool_calls) {
        results.push({
          type: "tool_call",
          data: {
            id: toolCall.id,
            name: toolCall.name,
            args: toolCall.args,
          },
        });
      }
    }
  }

  // 工具消息
  if (lastMessage._getType() === "tool") {
    const toolMessage = lastMessage as any;
    try {
      const result = JSON.parse(toolMessage.content);
      results.push({
        type: "tool_result",
        data: {
          toolName: toolMessage.name,
          result,
        },
      });

      // 如果是 updateProfile 或 confirmOutline，发送状态更新
      if (result.success) {
        if (toolMessage.name === "updateProfile" && result.profile) {
          results.push({
            type: "state_update",
            data: {
              goal: result.profile.goal,
              background: result.profile.background,
              outcome: result.profile.outcome,
            },
          });
        } else if (toolMessage.name === "confirmOutline" && result.outline) {
          results.push({
            type: "state_update",
            data: {
              outline: result.outline,
              interviewStatus: "completed",
            },
          });
        }
      }
    } catch {
      // 解析失败，跳过
    }
  }

  return results;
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
