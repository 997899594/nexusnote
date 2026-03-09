import { describe, expect, test } from "bun:test";
import { routeBasedOnProfile } from "./nodes/router";

describe("routeBasedOnProfile", () => {
  test("returns ready_to_outline when profile complete", () => {
    const route = routeBasedOnProfile({
      goal: "learn rust",
      background: "beginner",
      outcome: "build cli",
      outline: null,
      messages: [],
      interviewStatus: "collecting",
    } as any);

    expect(route).toBe("ready_to_outline");
  });

  test("returns collecting when background is none", () => {
    const route = routeBasedOnProfile({
      goal: "learn rust",
      background: "none",
      outcome: "build cli",
      outline: null,
      messages: [],
      interviewStatus: "collecting",
    } as any);

    expect(route).toBe("collecting");
  });
});
