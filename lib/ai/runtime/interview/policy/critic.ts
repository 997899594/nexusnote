export interface AntiNoiseGateInput {
  changesOutlineDecision: boolean;
  inferableFromEvidence: boolean;
  isSemanticallyRedundant: boolean;
}

export function passesAntiNoiseGates(input: AntiNoiseGateInput): {
  allowed: boolean;
  reason?: "no_outline_delta" | "inferable" | "redundant";
} {
  if (!input.changesOutlineDecision) return { allowed: false, reason: "no_outline_delta" };
  if (input.inferableFromEvidence) return { allowed: false, reason: "inferable" };
  if (input.isSemanticallyRedundant) return { allowed: false, reason: "redundant" };
  return { allowed: true };
}
