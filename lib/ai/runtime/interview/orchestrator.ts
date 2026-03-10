import type { InterviewMode, InterviewStrategy, StrategyRunInput } from "./types";

export function createInterviewOrchestrator(deps: {
  traditional: InterviewStrategy;
  intelligent: InterviewStrategy;
}) {
  return {
    run(mode: InterviewMode, input: StrategyRunInput) {
      if (mode === "intelligent") {
        return deps.intelligent.run(input);
      }
      return deps.traditional.run(input);
    },
  };
}
