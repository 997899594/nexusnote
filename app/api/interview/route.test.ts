import { describe, expect, test } from "bun:test";
import { InterviewRequestSchema } from "@/lib/ai/validation";

describe("InterviewRequestSchema", () => {
  test("accepts AI SDK v6 format with parts", () => {
    const parsed = InterviewRequestSchema.parse({
      messages: [{ role: "user", parts: [{ type: "text", text: "hi" }] }],
      threadId: "t-1",
    });
    expect(parsed.messages).toHaveLength(1);
  });

  test("accepts null courseId", () => {
    const parsed = InterviewRequestSchema.parse({
      messages: [{ role: "user", parts: [{ type: "text", text: "hello" }] }],
      threadId: "t-1",
      courseId: null,
    });
    expect(parsed.courseId ?? null).toBeNull();
  });

  test("accepts intelligent mode request", () => {
    const parsed = InterviewRequestSchema.parse({
      messages: [{ role: "user", parts: [{ type: "text", text: "我想学 LangGraph" }] }],
      threadId: "t-1",
      mode: "intelligent",
    });

    expect(parsed.mode).toBe("intelligent");
  });

  test("accepts mode switch request", () => {
    const parsed = InterviewRequestSchema.parse({
      messages: [{ role: "user", parts: [{ type: "text", text: "继续" }] }],
      mode: "traditional",
      modeSwitchRequested: "intelligent",
    });

    expect(parsed.modeSwitchRequested).toBe("intelligent");
  });

  test("rejects invalid mode", () => {
    const parsed = InterviewRequestSchema.safeParse({
      messages: [{ role: "user", parts: [{ type: "text", text: "x" }] }],
      mode: "invalid",
    });

    expect(parsed.success).toBe(false);
  });

  test("rejects empty messages array", () => {
    const parsed = InterviewRequestSchema.safeParse({ messages: [], threadId: "t-1" });
    expect(parsed.success).toBe(false);
  });

  test("rejects missing messages field", () => {
    const parsed = InterviewRequestSchema.safeParse({ threadId: "t-1" });
    expect(parsed.success).toBe(false);
  });

  test("rejects blank idempotencyKey", () => {
    const parsed = InterviewRequestSchema.safeParse({
      messages: [{ role: "user", parts: [{ type: "text", text: "hi" }] }],
      threadId: "t-1",
      idempotencyKey: "   ",
    });
    expect(parsed.success).toBe(false);
  });

  test("accepts AI SDK id field", () => {
    const parsed = InterviewRequestSchema.parse({
      messages: [{ role: "user", parts: [{ type: "text", text: "hello" }] }],
      id: "session-123",
      mode: "traditional",
    });
    expect(parsed.id).toBe("session-123");
  });

  test("accepts multiple text parts", () => {
    const parsed = InterviewRequestSchema.parse({
      messages: [
        {
          role: "user",
          parts: [
            { type: "text", text: "Hello" },
            { type: "text", text: "World" },
          ],
        },
      ],
      id: "session-123",
    });
    expect(parsed.messages).toHaveLength(1);
  });
});
