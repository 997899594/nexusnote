import { describe, expect, test } from "bun:test";
import { parseSseLine } from "./streamEnvelope";

describe("parseSseLine", () => {
  test("parses data line", () => {
    const event = parseSseLine('data: {"type":"done"}');
    expect(event?.type).toBe("done");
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
