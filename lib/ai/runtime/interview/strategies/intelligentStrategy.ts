/**
 * Intelligent Strategy - 智能访谈策略
 *
 * 使用 LangGraph + QVS 决策引擎的智能访谈流程
 *
 * TODO: 当前为简化实现，直接复用 traditional 策略
 * 未来可以添加：
 * - QVS 问题价值评分
 * - 反噪声门控
 * - 动态问题生成
 */

import { HumanMessage } from "@langchain/core/messages";
import { createInterviewGraph, type InterviewState } from "@/lib/ai/langgraph/interview";
import type { InterviewToolContext } from "@/lib/ai/langgraph/interview/tools";
import { formatGraphStreamEvent } from "@/lib/ai/runtime/interview/streaming";
import type { InterviewStrategy, StrategyRunInput } from "@/lib/ai/runtime/interview/types";

export interface IntelligentStrategyDeps {
  createGraph: typeof createInterviewGraph;
  // 未来可以注入 QVS 引擎、决策器等
}

const defaultDeps: IntelligentStrategyDeps = {
  createGraph: createInterviewGraph,
};

/**
 * 创建智能访谈策略
 *
 * 当前实现：复用 traditional 策略的 LangGraph 流程
 * 未来扩展：添加 QVS 决策、动态问题生成等
 */
export function createIntelligentStrategy(
  ctx?: InterviewToolContext,
  deps: IntelligentStrategyDeps = defaultDeps,
): InterviewStrategy {
  return {
    async *run(input: StrategyRunInput) {
      yield {
        type: "session.meta",
        data: {
          mode: "intelligent",
          turnIndex: 1,
        },
      };

      // 如果没有提供 ctx，使用 input 中的信息创建
      const toolContext: InterviewToolContext = ctx ?? {
        userId: input.userId,
        courseId: input.courseId,
      };

      // 创建 LangGraph 实例
      const graph = deps.createGraph(toolContext);

      const initialState: Partial<InterviewState> = {
        goal: input.profile.goal,
        background: input.profile.background,
        outcome: input.profile.outcome,
        messages: [new HumanMessage(input.message)],
        outline: null,
        interviewStatus: "collecting",
      };

      const config = {
        configurable: {
          thread_id: input.threadId,
        },
      };

      // 流式执行 LangGraph
      const graphStream = await graph.stream(initialState, {
        ...config,
        streamMode: "values",
      });

      for await (const event of graphStream) {
        const formatted = formatGraphStreamEvent(event);
        for (const streamEvent of formatted) {
          yield streamEvent;
        }
      }
    },
  };
}

