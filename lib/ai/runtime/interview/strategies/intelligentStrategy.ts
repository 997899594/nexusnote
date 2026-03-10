import { passesAntiNoiseGates } from "@/lib/ai/runtime/interview/policy/critic";
import { computeQvs } from "@/lib/ai/runtime/interview/policy/qvs";
import type { InterviewStrategy, StrategyRunInput } from "@/lib/ai/runtime/interview/types";

export function createIntelligentStrategy(): InterviewStrategy {
  return {
    async *run(input: StrategyRunInput) {
      yield {
        type: "session.meta",
        data: {
          mode: "intelligent",
          turnIndex: 1,
        },
      };

      const qvs = computeQvs({
        impact: 0.9,
        uncertainty: 0.8,
        actionability: 0.85,
        userCost: 0.2,
        redundancyPenalty: 0.1,
      });

      const gate = passesAntiNoiseGates({
        changesOutlineDecision: qvs > 0,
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

      if (!gate.allowed) {
        yield {
          type: "warning",
          data: {
            code: "LOW_GAIN",
            message: "当前回合没有足够高价值问题，先预览大纲。",
          },
        };
        yield {
          type: "outline.preview",
          data: {
            outline: {
              title: "初始学习大纲",
              sections: [],
            },
            version: 1,
          },
        };
        return;
      }

      const question = `为了生成更可执行的大纲，我需要一个关键信息：${input.message} 里最想优先落地的部分是什么？`;

      yield {
        type: "question.selected",
        data: {
          question,
          unknownKey: "priority_scope",
          expectedImpact: "high",
        },
      };

      yield {
        type: "message",
        data: {
          role: "assistant",
          content: question,
        },
      };

      yield {
        type: "state.patch",
        data: {
          mode: "intelligent",
          signalsPatch: {
            priority_scope: {
              value: null,
              confidence: 0.3,
              evidence: [input.message],
              lastUpdatedTurn: 1,
            },
          },
          stopScore: 0.2,
        },
      };
    },
  };
}
