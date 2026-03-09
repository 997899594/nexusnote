import { describe, expect, test } from "bun:test";
import { StreamEventSchema } from "./contracts";

describe("StreamEventSchema", () => {
  test("accepts message event", () => {
    const parsed = StreamEventSchema.parse({
      type: "message",
      data: { role: "assistant", content: "hello" },
    });

    expect(parsed.type).toBe("message");
  });

  test("accepts interrupt event", () => {
    const parsed = StreamEventSchema.parse({
      type: "interrupt",
      data: { reason: "confirm_outline" },
    });

    expect(parsed.type).toBe("interrupt");
  });

  test("rejects invalid type", () => {
    expect(() => StreamEventSchema.parse({ type: "invalid", data: {} })).toThrow();
  });
});
