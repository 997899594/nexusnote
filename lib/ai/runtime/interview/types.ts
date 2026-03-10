import type { StreamEvent } from "@/lib/ai/runtime/contracts";

export type InterviewMode = "traditional" | "intelligent";

export interface InterviewProfile {
  goal: string | null;
  background: string | null;
  outcome: string | null;
}

export interface StrategyRunInput {
  message: string;
  threadId: string;
  courseId: string;
  userId: string;
  profile: InterviewProfile;
  modeSwitchRequested?: InterviewMode;
}

export interface InterviewStrategy {
  run(input: StrategyRunInput): AsyncGenerator<StreamEvent>;
}
