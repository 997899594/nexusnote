/**
 * Tests for interviewTransport
 */

import { describe, expect, mock, test } from "bun:test";
import type { StreamEvent } from "@/lib/ai/runtime/contracts";
import { createInterviewStream, InterviewTransportController } from "./interviewTransport";

// Helper to create mock SSE response
function createMockSseResponse(events: Array<{ type: string; data: unknown }>): Response {
  const lines = events.map((e) => `data: ${JSON.stringify(e)}\n`).join("");

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(lines));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "X-Course-Id": "test-course-123",
    },
  });
}

describe("createInterviewStream", () => {
  test("parses SSE events correctly", async () => {
    const mockResponse = createMockSseResponse([
      { type: "message", data: { role: "assistant", content: "Hello" } },
      { type: "done", data: {} },
    ]);

    global.fetch = mock(() => Promise.resolve(mockResponse)) as unknown as typeof fetch;

    const result = await createInterviewStream({
      message: "Hi",
      threadId: "thread-1",
      courseId: null,
      mode: "traditional",
    });

    expect(result.courseId).toBe("test-course-123");

    const events: StreamEvent[] = [];
    for await (const event of result.events) {
      events.push(event);
    }

    expect(events).toHaveLength(2);
    expect(events[0].type).toBe("message");
    expect(events[1].type).toBe("done");
  });

  test("handles HTTP errors", async () => {
    global.fetch = mock(() =>
      Promise.resolve(
        new Response(null, {
          status: 500,
          statusText: "Internal Server Error",
        }),
      ),
    ) as unknown as typeof fetch;

    await expect(
      createInterviewStream({
        message: "Hi",
        threadId: "thread-1",
        courseId: null,
        mode: "traditional",
      }),
    ).rejects.toThrow("HTTP 500");
  });

  test("handles missing response body", async () => {
    global.fetch = mock(() =>
      Promise.resolve(
        new Response(null, {
          status: 200,
        }),
      ),
    ) as unknown as typeof fetch;

    await expect(
      createInterviewStream({
        message: "Hi",
        threadId: "thread-1",
        courseId: null,
        mode: "traditional",
      }),
    ).rejects.toThrow("No response body");
  });

  test("includes modeSwitchRequested when provided", async () => {
    let capturedBody: string | null = null;

    global.fetch = mock((_url, options) => {
      capturedBody = options?.body as string;
      return Promise.resolve(createMockSseResponse([{ type: "done", data: {} }]));
    }) as unknown as typeof fetch;

    await createInterviewStream({
      message: "Hi",
      threadId: "thread-1",
      courseId: null,
      mode: "traditional",
      modeSwitchRequested: "intelligent",
    });

    expect(capturedBody).toBeTruthy();
    const parsed = JSON.parse(capturedBody!);
    expect(parsed.modeSwitchRequested).toBe("intelligent");
  });

  test("respects abort signal", async () => {
    const controller = new AbortController();

    // Create a stream that never ends
    const stream = new ReadableStream({
      start() {
        // Never close
      },
    });

    global.fetch = mock(() =>
      Promise.resolve(
        new Response(stream, {
          headers: { "Content-Type": "text/event-stream" },
        }),
      ),
    ) as unknown as typeof fetch;

    const resultPromise = createInterviewStream({
      message: "Hi",
      threadId: "thread-1",
      courseId: null,
      mode: "traditional",
      signal: controller.signal,
    });

    // Abort immediately
    controller.abort();

    const result = await resultPromise;

    // Should stop iteration when aborted
    const events: StreamEvent[] = [];
    for await (const event of result.events) {
      events.push(event);
    }

    expect(events).toHaveLength(0);
  });
});

describe("InterviewTransportController", () => {
  test("aborts previous request when sending new one", async () => {
    const controller = new InterviewTransportController();

    let firstAborted = false;
    let secondAborted = false;

    // Mock fetch to track abort signals
    global.fetch = mock((_url, options) => {
      const signal = options?.signal as AbortSignal;

      signal?.addEventListener("abort", () => {
        if (!firstAborted) {
          firstAborted = true;
        } else {
          secondAborted = true;
        }
      });

      // Return a stream that never ends
      const stream = new ReadableStream({
        start() {
          // Never close
        },
      });

      return Promise.resolve(
        new Response(stream, {
          headers: { "Content-Type": "text/event-stream" },
        }),
      );
    }) as unknown as typeof fetch;

    // Start first request
    const _first = controller.send({
      message: "First",
      threadId: "thread-1",
      courseId: null,
      mode: "traditional",
    });

    // Start second request (should abort first)
    const _second = controller.send({
      message: "Second",
      threadId: "thread-1",
      courseId: null,
      mode: "traditional",
    });

    // Wait a bit for abort to propagate
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(firstAborted).toBe(true);
    expect(secondAborted).toBe(false);
  });

  test("abort() stops current request", async () => {
    const controller = new InterviewTransportController();

    let aborted = false;

    global.fetch = mock((_url, options) => {
      const signal = options?.signal as AbortSignal;

      signal?.addEventListener("abort", () => {
        aborted = true;
      });

      const stream = new ReadableStream({
        start() {
          // Never close
        },
      });

      return Promise.resolve(
        new Response(stream, {
          headers: { "Content-Type": "text/event-stream" },
        }),
      );
    }) as unknown as typeof fetch;

    // Start request
    controller.send({
      message: "Test",
      threadId: "thread-1",
      courseId: null,
      mode: "traditional",
    });

    // Abort
    controller.abort();

    // Wait for abort to propagate
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(aborted).toBe(true);
  });
});
