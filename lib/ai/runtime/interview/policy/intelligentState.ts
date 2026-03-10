export interface IntelligentSignalState {
  value: unknown;
  confidence: number;
  evidence: string[];
  lastUpdatedTurn: number;
}

export interface IntelligentInterviewState {
  signals: Record<string, IntelligentSignalState>;
  stopScore: number;
  decisionLog: Array<{
    decisionAtStake: string;
    qvs: number;
    asked: boolean;
    reason: string;
  }>;
}
