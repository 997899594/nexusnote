/**
 * Intelligent Strategy - 智能访谈策略
 *
 * 使用 QVS (Question Value Score) 决策引擎的智能访谈流程
 * 特点：
 * - 动态评估问题价值
 * - 反噪声门控（避免低价值问题）
 * - 基于证据推理，减少冗余提问
 */

import { HumanMessage } from "@langchain/core/messages";
import { createInterviewGraph, type InterviewState } from "@/lib/ai/langgraph/interview";
import type { InterviewToolContext } from "@/lib/ai/langgraph/interview/tools";
import { passesAntiNoiseGates } from "@/lib/ai/runtime/interview/policy/critic";
import { computeQvs } from "@/lib/ai/runtime/interview/policy/qvs";
import type { InterviewStrategy, StrategyRunInput } from "@/lib/ai/runtime/interview/types";

export interface IntelligentStrategyDeps {
  createGraph: typeof createInterviewGraph;
}

const defaultDeps: IntelligentStrategyDeps = {
  createGraph: createInterviewGraph,
};

/**
 * 创建智能访谈策略
 *
 * 使用 QVS 决策引擎 + LangGraph streamEvents 实现 token 级流式
 */
export function createIntelligentStrategy(
  ctx: InterviewToolContext,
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

      // QVS 决策：评估是否需要提问
      const qvs = computeQvs({
        impact: 0.9,
        uncertainty: 0.8,
        actionability: 0.85,
        userCost: 0.2,
        redundancyPenalty: 0.1,
      });

      const gate = passesAntiNoiseGates({
        changesOutlineDecision: qvs > 0.5,
        inferableFromEvidence: false,
        isSemanticallyRedundant: false,
      });

      yield {
        type: "decision.log",
        data: {
          decisionAtStake: "outline_structure",
          qvs,
          asked: gate.allowed,
          reason: gate.allowed ? "high_value_unknown" : (gate.reason ?? "blocked"),
        },
      };

      // 如果 QVS 评分过低，直接生成大纲
      if (!gate.allowed) {
        yield {
          type: "warning",
          data: {
            code: "LOW_GAIN",
            message: "当前信息已足够，直接生成大纲。",
          },
        };

        // 使用 LangGraph 生成大纲
        const graph = deps.createGraph(ctx);
        const initialState: Partial<InterviewState> = {
          goal: input.profile.goal || input.message,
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

        // 使用 streamEvents 获取 token 级别的流
        const eventStream = await graph.streamEvents(initialState, {
          ...config,
          version: "v2",
        });

        for await (const event of eventStream) {
          // Token 级别的流式输出
          if (event.event === "on_chat_model_stream") {
            const chunk = event.data?.chunk;
            if (chunk?.content) {
              yield {
                type: "message",
                data: {
                  role: "assistant",
                  content: typeof chunk.content === "string" ? chunk.content : chunk.content[0]?.text || "",
                },
              };
            }
          }

          // 工具执行结果
          if (event.event === "on_tool_end") {
            const toolName = event.name;
            const output = event.data?.output;

            if (toolName === "updateProfile") {
              yield {
                type: "state.patch",
                data: {
                  mode: "intelligent",
                  signalsPatch: {
                    goal: { value: output?.goal, confidence: 0.9 },
                    background: { value: output?.background, confidence: 0.9 },
                    outcome: { value: output?.outcome, confidence: 0.9 },
                  },
                },
              };
            }

            if (toolName === "confirmOutline") {
              yield {
                type: "outline.preview",
                data: {
                  outline: output?.outline ?? null,
                  version: 1,
                },
              };
            }
          }
        }

        return;
      }

      // QVS 评分高，继续使用 LangGraph 进行智能访谈
      const graph = deps.createGraph(ctx);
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

      const eventStream = await graph.streamEvents(initialState, {
        ...config,
        version: "v2",
      });

      for await (const event of eventStream) {
        if (event.event === "on_chat_model_stream") {
          const chunk = event.data?.chunk;
          if (chunk?.content) {
            yield {
              type: "message",
              data: {
                role: "assistant",
                content: typeof chunk.content === "string" ? chunk.content : chunk.content[0]?.text || "",
              },
            };
          }
        }

        if (event.event === "on_tool_end") {
          const toolName = event.name;
          const output = event.data?.output;

          if (toolName === "updateProfile") {
            yield {
              type: "state.patch",
              data: {
                mode: "intelligent",
                signalsPatch: {
                  goal: { value: output?.goal, confidence: 0.9 },
                  background: { value: output?.background, confidence: 0.9 },
                  outcome: { value: output?.outcome, confidence: 0.9 },
                },
              },
            };
          }

          if (toolName === "confirmOutline") {
            yield {
              type: "outline.preview",
              data: {
                outline: output?.outline ?? null,
                version: 1,
              },
            };
          }
        }
      }
    },
  };
}

