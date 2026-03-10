import { describe, expect, test } from "bun:test";
import { computeQvs } from "./qvs";

describe("computeQvs", () => {
  test("returns higher score for higher impact uncertain actionable candidate", () => {
    const highValue = computeQvs({
      impact: 0.9,
      uncertainty: 0.9,
      actionability: 0.8,
      userCost: 0.1,
      redundancyPenalty: 0,
    });

    const lowValue = computeQvs({
      impact: 0.3,
      uncertainty: 0.2,
      actionability: 0.3,
      userCost: 0.1,
      redundancyPenalty: 0.1,
    });

    expect(highValue).toBeGreaterThan(lowValue);
  });
});
