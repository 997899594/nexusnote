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
