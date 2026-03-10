/**
 * interviewTransport - Clean transport layer for Interview SSE streaming
 *
 * Responsibilities:
 * - Fetch and parse SSE stream
 * - Event deduplication
 * - Error handling and normalization
 * - Abort support
 *
 * Does NOT handle:
 * - Domain state management (that's the reducer)
 * - UI state (that's the hook)
 * - Message accumulation (that's the hook)
 */

import type { StreamEvent } from "@/lib/ai/runtime/contracts";
import { parseSseLine } from "./streamEnvelope";

// ============================================
// Types
// ============================================

export interface InterviewTransportOptions {
  message: string;
  threadId: string;
  courseId: string | null;
  mode: "traditional" | "intelligent";
  modeSwitchRequested?: "traditional" | "intelligent";
  signal?: AbortSignal;
}

export interface InterviewTransportResult {
  events: AsyncIterable<StreamEvent>;
  courseId: string | null;
}

// ============================================
// Transport
// ============================================

export async function createInterviewStream(
  options: InterviewTransportOptions,
): Promise<InterviewTransportResult> {
  const { message, threadId, courseId, mode, modeSwitchRequested, signal } = options;

  // Build request payload
  const payload = {
    message,
    threadId,
    courseId,
    mode,
    ...(modeSwitchRequested ? { modeSwitchRequested } : {}),
  };

  // Fetch
  const response = await fetch("/api/interview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  // Extract courseId from headers
  const responseCourseId = response.headers.get("X-Course-Id");

  // Check response
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  if (!response.body) {
    throw new Error("No response body");
  }

  // Return async iterable
  return {
    courseId: responseCourseId,
    events: parseInterviewStream(response.body, signal),
  };
}

// ============================================
// Stream Parser
// ============================================

async function* parseInterviewStream(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncIterable<StreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const seenEventIds = new Set<string>();

  let buffer = "";

  try {
    while (true) {
      // Check abort
      if (signal?.aborted) {
        break;
      }

      const { done, value } = await reader.read();
      if (done) break;

      // Decode and buffer
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      // Parse lines
      for (const line of lines) {
        if (!line.trim() || !line.startsWith("data: ")) continue;

        try {
          const event = parseSseLine(line, seenEventIds);
          if (event) {
            yield event;
          }
        } catch (error) {
          console.error("[InterviewTransport] Parse error:", error);
          // Continue parsing other lines
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

// ============================================
// Concurrent Request Prevention
// ============================================

export class InterviewTransportController {
  private activeRequest: AbortController | null = null;

  /**
   * Send a message, aborting any in-flight request
   */
  async send(
    options: Omit<InterviewTransportOptions, "signal">,
  ): Promise<InterviewTransportResult> {
    // Abort previous request if any
    if (this.activeRequest) {
      this.activeRequest.abort();
    }

    // Create new abort controller
    const controller = new AbortController();
    this.activeRequest = controller;

    try {
      const result = await createInterviewStream({
        ...options,
        signal: controller.signal,
      });

      return result;
    } finally {
      // Clear active request if it's still this one
      if (this.activeRequest === controller) {
        this.activeRequest = null;
      }
    }
  }

  /**
   * Abort current request
   */
  abort(): void {
    if (this.activeRequest) {
      this.activeRequest.abort();
      this.activeRequest = null;
    }
  }
}
