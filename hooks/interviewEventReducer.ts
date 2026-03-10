/**
 * interviewEventReducer - Pure function state machine for Interview
 *
 * Handles all state transitions from canonical events.
 * No side effects, no async, no UI logic - just state in, state out.
 */

import type { StreamEvent } from "@/lib/ai/runtime/contracts";
import type { LearningLevel, OutlineData } from "@/stores/interview";

// ============================================
// State Types
// ============================================

export type InterviewMode = "traditional" | "intelligent";

export type InterviewStatus = "idle" | "submitted" | "streaming" | "error";

export interface InterviewState {
  // Mode
  effectiveMode: InterviewMode;
  pendingModeSwitch?: InterviewMode;

  // Status
  status: InterviewStatus;

  // Session
  courseId: string | null;

  // Profile (traditional mode)
  profile: {
    goal?: string | null;
    background?: LearningLevel;
    outcome?: string | null;
  };

  // Outline
  outline: OutlineData | null;
  isOutlineLoading: boolean;

  // Completion
  interviewCompleted: boolean;
}

// ============================================
// Initial State
// ============================================

export function createInitialState(initialMode: InterviewMode = "traditional"): InterviewState {
  return {
    effectiveMode: initialMode,
    pendingModeSwitch: undefined,
    status: "idle",
    courseId: null,
    profile: {},
    outline: null,
    isOutlineLoading: false,
    interviewCompleted: false,
  };
}

// ============================================
// Helper: Learning Level Type Guard
// ============================================

function isLearningLevel(value: unknown): value is LearningLevel {
  return (
    value === "none" || value === "beginner" || value === "intermediate" || value === "advanced"
  );
}

// ============================================
// Reducer
// ============================================

export function interviewEventReducer(state: InterviewState, event: StreamEvent): InterviewState {
  switch (event.type) {
    case "mode.switch": {
      // Server confirmed mode switch - update effective mode
      return {
        ...state,
        effectiveMode: event.data.requested,
        pendingModeSwitch: undefined,
      };
    }

    case "state.patch": {
      // Traditional mode profile patch
      if (event.data.mode === "traditional") {
        const profilePatch = event.data.profile;
        const nextProfile: typeof state.profile = { ...state.profile };

        if (profilePatch.goal === null || typeof profilePatch.goal === "string") {
          nextProfile.goal = profilePatch.goal;
        }
        if (isLearningLevel(profilePatch.background)) {
          nextProfile.background = profilePatch.background;
        }
        if (profilePatch.outcome === null || typeof profilePatch.outcome === "string") {
          nextProfile.outcome = profilePatch.outcome;
        }

        return { ...state, profile: nextProfile };
      }
      // Intelligent mode - ignore for now
      return state;
    }

    case "state_update": {
      // Generic state update (can include profile, outline, status)
      const payload = event.data;
      const nextState: Partial<InterviewState> = {};

      // Profile updates
      const nextProfile: typeof state.profile = { ...state.profile };
      let profileChanged = false;

      if ("goal" in payload && (payload.goal === null || typeof payload.goal === "string")) {
        nextProfile.goal = payload.goal;
        profileChanged = true;
      }
      if ("background" in payload && isLearningLevel(payload.background)) {
        nextProfile.background = payload.background;
        profileChanged = true;
      }
      if (
        "outcome" in payload &&
        (payload.outcome === null || typeof payload.outcome === "string")
      ) {
        nextProfile.outcome = payload.outcome;
        profileChanged = true;
      }

      if (profileChanged) {
        nextState.profile = nextProfile;
      }

      // Outline update
      if ("outline" in payload && payload.outline) {
        nextState.outline = payload.outline as OutlineData;
      }

      // Interview completion
      if ("interviewStatus" in payload && payload.interviewStatus === "completed") {
        nextState.interviewCompleted = true;
        nextState.isOutlineLoading = false;
      }

      return { ...state, ...nextState };
    }

    case "outline.preview": {
      // Outline preview update
      if (event.data.outline) {
        return {
          ...state,
          outline: event.data.outline as OutlineData,
        };
      }
      return state;
    }

    case "done": {
      // Stream completed successfully
      return {
        ...state,
        status: "idle",
      };
    }

    case "error": {
      // Stream error
      return {
        ...state,
        status: "error",
      };
    }

    // Events that don't affect domain state
    case "message":
    case "tool_call":
    case "tool_result":
    case "session.meta":
    case "decision.log":
    case "question.selected":
    case "warning":
    case "interrupt":
      return state;

    default: {
      // Exhaustiveness check
      const _exhaustive: never = event;
      return state;
    }
  }
}

// ============================================
// User Actions (not events, but state transitions)
// ============================================

export interface ModeSelectionInput {
  currentMode: InterviewMode;
  requestedMode: InterviewMode;
  hasSubmittedTurn: boolean;
}

export interface ModeSelectionResult {
  effectiveMode: InterviewMode;
  pendingModeSwitch?: InterviewMode;
}

/**
 * Resolve mode selection logic:
 * - If same mode: no change
 * - If no turn submitted yet: switch immediately
 * - If turn submitted: mark as pending, wait for server confirmation
 */
export function resolveModeSelection(input: ModeSelectionInput): ModeSelectionResult {
  if (input.requestedMode === input.currentMode) {
    return { effectiveMode: input.currentMode };
  }

  if (!input.hasSubmittedTurn) {
    return { effectiveMode: input.requestedMode };
  }

  return {
    effectiveMode: input.currentMode,
    pendingModeSwitch: input.requestedMode,
  };
}
