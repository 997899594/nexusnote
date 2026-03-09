/**
 * Tool Node - 工具执行节点
 *
 * 职责：
 * 1. 解析 AI 消息中的工具调用
 * 2. 执行对应的工具
 * 3. 返回工具结果
 *
 * 改进：
 * - 添加错误边界，单个工具失败不影响其他工具
 * - 返回详细错误信息，便于调试
 */

import { type AIMessage, ToolMessage } from "@langchain/core/messages";
import {
  replaceCurrentChapters,
  upsertCurrentPlan,
} from "@/lib/course/repositories/currentPlanRepository";
import type { InterviewState } from "../graph";
import type { Outline } from "../state";
import { ConfirmOutlineSchema, createInterviewTools, type InterviewToolContext } from "../tools";
import { routeBasedOnProfile } from "./router";

// ============================================
// Types
// ============================================

export interface ToolResult {
  toolCallId: string;
  toolName: string;
  result: unknown;
}

// ============================================
// Tool Node
// ============================================

/**
 * 创建 Tool 节点
 *
 * @param ctx - 工具上下文
 * @returns 节点函数
 */
export function createToolNode(ctx: InterviewToolContext) {
  const tools = createInterviewTools(ctx);

  return async function toolNode(state: InterviewState): Promise<Partial<InterviewState>> {
    const lastMessage = state.messages[state.messages.length - 1];

    // 检查是否有工具调用
    if (!lastMessage || lastMessage._getType() !== "ai") {
      return {};
    }

    const aiMessage = lastMessage as AIMessage;
    const toolCalls = aiMessage.tool_calls ?? [];

    if (toolCalls.length === 0) {
      return {};
    }

    // 执行所有工具调用
    const toolMessages: ToolMessage[] = [];
    const stateUpdates: Partial<InterviewState> = {};

    for (const toolCall of toolCalls) {
      const { name, args, id } = toolCall;

      if (!id) {
        continue;
      }

      try {
        let result: unknown;

        switch (name) {
          case "updateProfile": {
            const updateProfileResult = await tools.updateProfile.invoke(args);
            result = updateProfileResult;

            // 更新状态
            if (updateProfileResult.success && updateProfileResult.profile) {
              stateUpdates.goal = updateProfileResult.profile.goal;
              stateUpdates.background = updateProfileResult.profile.background;
              stateUpdates.outcome = updateProfileResult.profile.outcome;

              const profileRoute = routeBasedOnProfile({ ...state, ...stateUpdates });
              if (profileRoute === "collecting") {
                stateUpdates.interviewStatus = "collecting";
              } else {
                stateUpdates.interviewStatus = "ready";
              }
            }
            break;
          }
          case "confirmOutline": {
            const parsedArgs = ConfirmOutlineSchema.parse(args);
            const confirmOutlineResult = await tools.confirmOutline.invoke(parsedArgs);
            result = confirmOutlineResult;

            // 更新状态
            if (confirmOutlineResult.success && confirmOutlineResult.outline) {
              const outline = confirmOutlineResult.outline as Outline;
              stateUpdates.outline = outline;
              stateUpdates.interviewStatus = "completed";

              await upsertCurrentPlan(ctx.courseId, {
                title: outline.title,
                description: outline.description ?? null,
                difficulty: outline.difficulty,
                estimatedMinutes: outline.estimatedMinutes,
              });

              await replaceCurrentChapters(
                ctx.courseId,
                outline.chapters.map((chapter, index) => ({
                  chapterOrder: index + 1,
                  title: chapter.title,
                  description: chapter.description ?? null,
                  topics: chapter.topics ?? [],
                  estimatedMinutes: null,
                })),
              );
            }
            break;
          }
          default: {
            result = { success: false, error: `Unknown tool: ${name}` };
          }
        }

        // 创建工具结果消息
        toolMessages.push(
          new ToolMessage({
            content: JSON.stringify(result),
            tool_call_id: id,
            name,
          }),
        );
      } catch (error) {
        // 错误边界：单个工具失败不影响其他工具
        console.error(`[ToolNode] Tool ${name} error:`, error);
        const errorMessage = error instanceof Error ? error.message : "Unknown error";

        toolMessages.push(
          new ToolMessage({
            content: JSON.stringify({
              success: false,
              error: errorMessage,
              tool: name,
            }),
            tool_call_id: id,
            name,
          }),
        );
      }
    }

    return {
      messages: toolMessages,
      ...stateUpdates,
    };
  };
}
