import { HumanMessage } from "@langchain/core/messages";
import { createInterviewGraph, type InterviewState } from "@/lib/ai/langgraph/interview";
import type { InterviewToolContext } from "@/lib/ai/langgraph/interview/tools";
import { formatGraphStreamEvent } from "@/lib/ai/runtime/interview/streaming";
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
