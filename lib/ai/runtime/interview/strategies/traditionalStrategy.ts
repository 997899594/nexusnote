import { HumanMessage } from "@langchain/core/messages";
import { createInterviewGraph, type InterviewState } from "@/lib/ai/langgraph/interview";
import type { InterviewToolContext } from "@/lib/ai/langgraph/interview/tools";
import type { InterviewStrategy, StrategyRunInput } from "@/lib/ai/runtime/interview/types";

export interface TraditionalStrategyDeps {
  createGraph: typeof createInterviewGraph;
}

const defaultDeps: TraditionalStrategyDeps = {
  createGraph: createInterviewGraph,
};

export function createTraditionalStrategy(
  ctx: InterviewToolContext,
  deps: TraditionalStrategyDeps = defaultDeps,
): InterviewStrategy {
  return {
    async *run(input: StrategyRunInput) {
      yield {
        type: "session.meta",
        data: {
          mode: "traditional",
          turnIndex: 1,
        },
      };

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

        // 工具调用事件
        if (event.event === "on_chat_model_end") {
          const message = event.data?.output;
          if (message?.tool_calls && message.tool_calls.length > 0) {
            for (const toolCall of message.tool_calls) {
              yield {
                type: "tool_call",
                data: {
                  id: toolCall.id || "",
                  name: toolCall.name,
                  args: toolCall.args,
                },
              };
            }
          }
        }

        // 工具执行结果
        if (event.event === "on_tool_end") {
          const toolName = event.name;
          const output = event.data?.output;

          // updateProfile 工具
          if (toolName === "updateProfile") {
            yield {
              type: "state.patch",
              data: {
                mode: "traditional",
                profile: {
                  goal: output?.goal ?? null,
                  background: output?.background ?? null,
                  outcome: output?.outcome ?? null,
                },
              },
            };
          }

          // confirmOutline 工具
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

