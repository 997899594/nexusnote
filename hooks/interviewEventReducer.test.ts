/**
 * Tests for interviewEventReducer
 */

import { describe, expect, test } from "bun:test";
import type { StreamEvent } from "@/lib/ai/runtime/contracts";
import {
  createInitialState,
  interviewEventReducer,
  resolveModeSelection,
  type InterviewState,
} from "./interviewEventReducer";

describe("createInitialState", () => {
  test("creates initial state with default mode", () => {
    const state = createInitialState();
    expect(state.effectiveMode).toBe("traditional");
    expect(state.pendingModeSwitch).toBeUndefined();
    expect(state.status).toBe("idle");
    expect(state.courseId).toBeNull();
    expect(state.profile).toEqual({});
    expect(state.outline).toBeNull();
    expect(state.interviewCompleted).toBe(false);
  });

  test("creates initial state with custom mode", () => {
    const state = createInitialState("intelligent");
    expect(state.effectiveMode).toBe("intelligent");
  });
});

describe("resolveModeSelection", () => {
  test("no change when same mode", () => {
    const result = resolveModeSelection({
      currentMode: "traditional",
      requestedMode: "traditional",
      hasSubmittedTurn: false,
    });
    expect(result.effectiveMode).toBe("traditional");
    expect(result.pendingModeSwitch).toBeUndefined();
  });

  test("immediate switch when no turn submitted", () => {
    const result = resolveModeSelection({
      currentMode: "traditional",
      requestedMode: "intelligent",
      hasSubmittedTurn: false,
    });
    expect(result.effectiveMode).toBe("intelligent");
    expect(result.pendingModeSwitch).toBeUndefined();
  });

  test("pending switch when turn already submitted", () => {
    const result = resolveModeSelection({
      currentMode: "traditional",
      requestedMode: "intelligent",
      hasSubmittedTurn: true,
    });
    expect(result.effectiveMode).toBe("traditional");
    expect(result.pendingModeSwitch).toBe("intelligent");
  });
});

describe("interviewEventReducer", () => {
  test("mode.switch updates effective mode and clears pending", () => {
    const state: InterviewState = {
      ...createInitialState(),
      effectiveMode: "traditional",
      pendingModeSwitch: "intelligent",
    };

    const event: StreamEvent = {
      type: "mode.switch",
      data: { requested: "intelligent", effectiveFromTurn: 2 },
    };

    const next = interviewEventReducer(state, event);
    expect(next.effectiveMode).toBe("intelligent");
    expect(next.pendingModeSwitch).toBeUndefined();
  });

  test("state.patch updates profile in traditional mode", () => {
    const state = createInitialState();

    const event: StreamEvent = {
      type: "state.patch",
      data: {
        mode: "traditional",
        profile: {
          goal: "Learn React",
          background: "beginner",
          outcome: "Build apps",
        },
      },
    };

    const next = interviewEventReducer(state, event);
    expect(next.profile.goal).toBe("Learn React");
    expect(next.profile.background).toBe("beginner");
    expect(next.profile.outcome).toBe("Build apps");
  });

  test("state.patch ignores intelligent mode", () => {
    const state = createInitialState();

    const event: StreamEvent = {
      type: "state.patch",
      data: {
        mode: "intelligent",
        signalsPatch: { foo: "bar" },
      },
    };

    const next = interviewEventReducer(state, event);
    expect(next).toEqual(state);
  });

  test("state_update updates profile fields", () => {
    const state = createInitialState();

    const event: StreamEvent = {
      type: "state_update",
      data: {
        goal: "Master TypeScript",
        background: "intermediate",
      },
    };

    const next = interviewEventReducer(state, event);
    expect(next.profile.goal).toBe("Master TypeScript");
    expect(next.profile.background).toBe("intermediate");
  });

  test("state_update updates outline", () => {
    const state = createInitialState();

    const outline = {
      title: "React Course",
      sections: [],
    };

    const event: StreamEvent = {
      type: "state_update",
      data: { outline },
    };

    const next = interviewEventReducer(state, event);
    expect(next.outline).toEqual(outline);
  });

  test("state_update marks interview completed", () => {
    const state = createInitialState();

    const event: StreamEvent = {
      type: "state_update",
      data: { interviewStatus: "completed" },
    };

    const next = interviewEventReducer(state, event);
    expect(next.interviewCompleted).toBe(true);
    expect(next.isOutlineLoading).toBe(false);
  });

  test("outline.preview updates outline", () => {
    const state = createInitialState();

    const outline = {
      title: "Vue Course",
      sections: [],
    };

    const event: StreamEvent = {
      type: "outline.preview",
      data: { outline, version: 1 },
    };

    const next = interviewEventReducer(state, event);
    expect(next.outline).toEqual(outline);
  });

  test("done sets status to idle", () => {
    const state: InterviewState = {
      ...createInitialState(),
      status: "streaming",
    };

    const event: StreamEvent = {
      type: "done",
    };

    const next = interviewEventReducer(state, event);
    expect(next.status).toBe("idle");
  });

  test("error sets status to error", () => {
    const state: InterviewState = {
      ...createInitialState(),
      status: "streaming",
    };

    const event: StreamEvent = {
      type: "error",
      data: { message: "Something went wrong" },
    };

    const next = interviewEventReducer(state, event);
    expect(next.status).toBe("error");
  });

  test("message event does not change state", () => {
    const state = createInitialState();

    const event: StreamEvent = {
      type: "message",
      data: { role: "assistant", content: "Hello" },
    };

    const next = interviewEventReducer(state, event);
    expect(next).toEqual(state);
  });

  test("profile patch with null values", () => {
    const state: InterviewState = {
      ...createInitialState(),
      profile: {
        goal: "Old goal",
        background: "beginner",
      },
    };

    const event: StreamEvent = {
      type: "state.patch",
      data: {
        mode: "traditional",
        profile: {
          goal: null,
        },
      },
    };

    const next = interviewEventReducer(state, event);
    expect(next.profile.goal).toBeNull();
    expect(next.profile.background).toBe("beginner"); // unchanged
  });

  test("invalid learning level is ignored", () => {
    const state = createInitialState();

    const event: StreamEvent = {
      type: "state_update",
      data: {
        background: "invalid-level",
      },
    };

    const next = interviewEventReducer(state, event);
    expect(next.profile.background).toBeUndefined();
  });
});
