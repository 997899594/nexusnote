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

  test("accepts session.meta event", () => {
    const parsed = StreamEventSchema.parse({
      type: "session.meta",
      data: { mode: "traditional", turnIndex: 1 },
    });

    expect(parsed.type).toBe("session.meta");
  });

  test("accepts decision.log event", () => {
    const parsed = StreamEventSchema.parse({
      type: "decision.log",
      data: {
        decisionAtStake: "chapter_depth",
        qvs: 0.82,
        asked: true,
        reason: "highest impact unknown",
      },
    });

    expect(parsed.type).toBe("decision.log");
  });

  test("accepts traditional state.patch event", () => {
    const parsed = StreamEventSchema.parse({
      type: "state.patch",
      data: {
        mode: "traditional",
        profile: {
          goal: "Build a note app",
          background: "intermediate",
          outcome: "Ship MVP",
        },
      },
    });

    expect(parsed.type).toBe("state.patch");
  });

  test("accepts intelligent state.patch event", () => {
    const parsed = StreamEventSchema.parse({
      type: "state.patch",
      data: {
        mode: "intelligent",
        signalsPatch: {
          projectContext: { value: "SaaS", confidence: 0.7 },
        },
        stopScore: 0.56,
      },
    });

    expect(parsed.type).toBe("state.patch");
  });

  test("rejects invalid type", () => {
    expect(() => StreamEventSchema.parse({ type: "invalid", data: {} })).toThrow();
  });

  test("accepts mode.switch event", () => {
    const parsed = StreamEventSchema.parse({
      type: "mode.switch",
      data: { requested: "traditional", effectiveFromTurn: 2 },
    });
    expect(parsed.type).toBe("mode.switch");
  });

  test("rejects invalid mode.switch event", () => {
    expect(() =>
      StreamEventSchema.parse({
        type: "mode.switch",
        data: { requested: "foo", effectiveFromTurn: -1 },
      }),
    ).toThrow();
  });
});
