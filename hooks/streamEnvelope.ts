import { type StreamEvent, StreamEventSchema } from "@/lib/ai/runtime/contracts";

export type StreamEnvelopeEvent = StreamEvent & {
  eventId?: string;
};

export function parseSseLine(line: string, seenEventIds?: Set<string>): StreamEnvelopeEvent | null {
  if (!line.startsWith("data:")) return null;

  const json = line.slice(5).trim();
  if (!json) return null;

  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== "object") return null;

    const candidate = parsed as { eventId?: unknown } & Record<string, unknown>;

    if (candidate.eventId !== undefined && typeof candidate.eventId !== "string") {
      return null;
    }

    if (candidate.eventId && seenEventIds) {
      if (seenEventIds.has(candidate.eventId)) {
        return null;
      }
      seenEventIds.add(candidate.eventId);
    }

    const event = StreamEventSchema.parse(candidate) as StreamEnvelopeEvent;
    if (candidate.eventId) {
      event.eventId = candidate.eventId;
    }
    return event;
  } catch {
    return null;
  }
}
