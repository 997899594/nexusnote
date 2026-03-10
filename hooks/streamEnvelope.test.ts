import { describe, expect, test } from "bun:test";
import { parseSseLine } from "./streamEnvelope";

describe("parseSseLine", () => {
  test("parses data line", () => {
    const event = parseSseLine('data: {"type":"done"}');
    expect(event?.type).toBe("done");
  });

  test("parses structured data parts for state.patch and decision.log", () => {
    const statePatch = parseSseLine(
      'data: {"type":"state.patch","data":{"mode":"intelligent","signalsPatch":{"priority_scope":{"value":null}},"stopScore":0.2}}',
    );
    const decisionLog = parseSseLine(
      'data: {"type":"decision.log","data":{"decisionAtStake":"outline_structure","qvs":0.72,"asked":true,"reason":"high_value_unknown"}}',
    );

    expect(statePatch?.type).toBe("state.patch");
    expect(decisionLog?.type).toBe("decision.log");
  });

  test("returns null for duplicate eventId", () => {
    const seenEventIds = new Set<string>();
    const line =
      'data: {"eventId":"evt-1","type":"session.meta","data":{"mode":"traditional","turnIndex":1}}';

    expect(parseSseLine(line, seenEventIds)?.type).toBe("session.meta");
    expect(parseSseLine(line, seenEventIds)).toBeNull();
  });

  test("rejects non-canonical event type", () => {
    expect(parseSseLine('data: {"type":"legacy_event"}')).toBeNull();
  });

  test("returns null for unknown event type", () => {
    expect(parseSseLine('data: {"type":"unknown","data":{}}')).toBeNull();
  });

  test("returns null for non-data line", () => {
    expect(parseSseLine("event: ping")).toBeNull();
  });

  test("returns null for empty data payload", () => {
    expect(parseSseLine("data:   ")).toBeNull();
  });

  test("returns null for invalid json payload", () => {
    expect(parseSseLine("data: {invalid json}")).toBeNull();
  });
});
