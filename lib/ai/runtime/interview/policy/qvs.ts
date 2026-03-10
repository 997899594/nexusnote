export interface QvsInput {
  impact: number;
  uncertainty: number;
  actionability: number;
  userCost: number;
  redundancyPenalty: number;
}

export function computeQvs(input: QvsInput) {
  return (
    input.impact * input.uncertainty * input.actionability -
    input.userCost -
    input.redundancyPenalty
  );
}
