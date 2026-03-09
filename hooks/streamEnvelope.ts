export interface StreamEnvelopeEvent {
  type: "message" | "tool_call" | "tool_result" | "state_update" | "done" | "error" | "interrupt";
  data?: unknown;
}

const ALLOWED_EVENT_TYPES: ReadonlySet<StreamEnvelopeEvent["type"]> = new Set([
  "message",
  "tool_call",
  "tool_result",
  "state_update",
  "done",
  "error",
  "interrupt",
]);

export function parseSseLine(line: string): StreamEnvelopeEvent | null {
  if (!line.startsWith("data:")) return null;

  const json = line.slice(5).trim();
  if (!json) return null;

  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || !("type" in parsed)) return null;

    const eventType = (parsed as { type: unknown }).type;
    if (
      typeof eventType !== "string" ||
      !ALLOWED_EVENT_TYPES.has(eventType as StreamEnvelopeEvent["type"])
    ) {
      return null;
    }

    return parsed as StreamEnvelopeEvent;
  } catch {
    return null;
  }
}
