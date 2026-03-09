import { describe, expect, test } from "bun:test";
import { resolveInterviewState } from "@/lib/course/resolveInterviewState";

describe("resolveInterviewState export", () => {
  test("exports callable function", () => {
    expect(typeof resolveInterviewState).toBe("function");
  });
});
