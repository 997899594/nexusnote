import { describe, expect, test } from "bun:test";
import { InterviewRequestSchema } from "@/lib/ai/validation";

describe("InterviewRequestSchema", () => {
  test("accepts message and threadId", () => {
    const parsed = InterviewRequestSchema.parse({ message: "hi", threadId: "t-1" });
    expect(parsed.message).toBe("hi");
  });

  test("accepts null courseId", () => {
    const parsed = InterviewRequestSchema.parse({
      message: "hello",
      threadId: "t-1",
      courseId: null,
    });
    expect(parsed.courseId ?? null).toBeNull();
  });

  test("accepts intelligent mode request", () => {
    const parsed = InterviewRequestSchema.parse({
      message: "我想学 LangGraph",
      threadId: "t-1",
      mode: "intelligent",
    });

    expect(parsed.mode).toBe("intelligent");
  });

  test("accepts mode switch request", () => {
    const parsed = InterviewRequestSchema.parse({
      message: "继续",
      mode: "traditional",
      modeSwitchRequested: "intelligent",
    });

    expect(parsed.modeSwitchRequested).toBe("intelligent");
  });

  test("rejects invalid mode", () => {
    const parsed = InterviewRequestSchema.safeParse({
      message: "x",
      mode: "invalid",
    });

    expect(parsed.success).toBe(false);
  });

  test("rejects blank message", () => {
    const parsed = InterviewRequestSchema.safeParse({ message: "   ", threadId: "t-1" });
    expect(parsed.success).toBe(false);
  });

  test("rejects legacy payload field", () => {
    const parsed = InterviewRequestSchema.safeParse({ input: "hello", threadId: "t-1" });
    expect(parsed.success).toBe(false);
  });

  test("rejects blank idempotencyKey", () => {
    const parsed = InterviewRequestSchema.safeParse({
      message: "hi",
      threadId: "t-1",
      idempotencyKey: "   ",
    });
    expect(parsed.success).toBe(false);
  });
});
