import { describe, expect, test } from "bun:test";
import { passesAntiNoiseGates } from "./critic";

describe("passesAntiNoiseGates", () => {
  test("rejects low-value candidate that does not change outline decisions", () => {
    const result = passesAntiNoiseGates({
      changesOutlineDecision: false,
      inferableFromEvidence: false,
      isSemanticallyRedundant: false,
    });

    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("no_outline_delta");
  });

  test("accepts candidate that passes all anti-noise checks", () => {
    const result = passesAntiNoiseGates({
      changesOutlineDecision: true,
      inferableFromEvidence: false,
      isSemanticallyRedundant: false,
    });

    expect(result.allowed).toBe(true);
  });
});
