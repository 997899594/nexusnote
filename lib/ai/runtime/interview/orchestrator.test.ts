import { describe, expect, test } from "bun:test";
import type { StreamEvent } from "@/lib/ai/runtime/contracts";
import { createInterviewOrchestrator } from "./orchestrator";
import type { InterviewStrategy, StrategyRunInput } from "./types";

function createMockStrategy(tag: string, calls: string[]): InterviewStrategy {
  return {
    async *run(_input: StrategyRunInput): AsyncGenerator<StreamEvent> {
      calls.push(tag);
      yield { type: "done" };
    },
  };
}

describe("createInterviewOrchestrator", () => {
  test("routes traditional mode to traditional strategy", async () => {
    const calls: string[] = [];
    const orchestrator = createInterviewOrchestrator({
      traditional: createMockStrategy("traditional", calls),
      intelligent: createMockStrategy("intelligent", calls),
    });

    const stream = orchestrator.run("traditional", {
      message: "hi",
      threadId: "t-1",
      courseId: "c-1",
      userId: "u-1",
      profile: {
        goal: null,
        background: null,
        outcome: null,
      },
    });

    for await (const _event of stream) {
      // consume
    }

    expect(calls).toEqual(["traditional"]);
  });

  test("routes intelligent mode to intelligent strategy", async () => {
    const calls: string[] = [];
    const orchestrator = createInterviewOrchestrator({
      traditional: createMockStrategy("traditional", calls),
      intelligent: createMockStrategy("intelligent", calls),
    });

    const stream = orchestrator.run("intelligent", {
      message: "hi",
      threadId: "t-1",
      courseId: "c-1",
      userId: "u-1",
      profile: {
        goal: null,
        background: null,
        outcome: null,
      },
    });

    for await (const _event of stream) {
      // consume
    }

    expect(calls).toEqual(["intelligent"]);
  });
});
