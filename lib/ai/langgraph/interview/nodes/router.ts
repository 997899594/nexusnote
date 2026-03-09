/**
 * Router Node - 条件路由逻辑
 *
 * 决定下一步执行哪个节点：
 * - tools: LLM 调用了工具
 * - end: 没有工具调用，结束流程
 */

import type { AIMessage } from "@langchain/core/messages";
import type { InterviewState } from "../graph";
import { isAIMessage } from "../state";

/**
 * 路由结果
 */
export type RouteResult = "tools" | "end";

/**
 * 条件路由：判断下一步
 *
 * 1. 检查最后一条消息是否为 AI 消息
 * 2. 检查是否有工具调用
 * 3. 有工具调用 → tools，否则 → end
 */
export function shouldRoute(state: InterviewState): RouteResult {
  const lastMessage = state.messages[state.messages.length - 1];

  // 没有 AI 消息，结束
  if (!lastMessage || !isAIMessage(lastMessage)) {
    return "end";
  }

  // 检查是否有工具调用
  const aiMessage = lastMessage as AIMessage;
  if (!aiMessage.tool_calls || aiMessage.tool_calls.length === 0) {
    return "end";
  }

  return "tools";
}

/**
 * 基于 profile 状态的路由
 *
 * 用于判断当前应该：
 * - collecting: 继续收集指标
 * - ready_to_outline: 可以生成大纲
 */
export type ProfileRouteResult = "collecting" | "ready_to_outline";

export function routeBasedOnProfile(state: InterviewState): ProfileRouteResult {
  const hasCompleteProfile = Boolean(
    state.goal && state.background && state.background !== "none" && state.outcome,
  );

  if (hasCompleteProfile) {
    return "ready_to_outline";
  }

  // 继续收集
  return "collecting";
}
