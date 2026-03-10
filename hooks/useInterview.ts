/**
 * useInterview - Interview Hook with Transport + Reducer Architecture
 *
 * 2026 Refactored Architecture:
 * - Transport layer: handles SSE streaming, parsing, deduplication
 * - Reducer layer: pure function state machine for domain state
 * - Hook layer: React integration, message accumulation, UI state
 *
 * Clean separation of concerns:
 * - Transport: network + parsing
 * - Reducer: domain logic
 * - Hook: React + UI
 */

import type { UIMessage } from "ai";
import { nanoid } from "nanoid";
import { useEffect, useReducer, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { parseApiError } from "@/lib/api/client";
import { useInterviewStore } from "@/stores/interview";
import {
  createInitialState,
  type InterviewMode,
  interviewEventReducer,
  resolveModeSelection,
} from "./interviewEventReducer";
import { InterviewTransportController } from "./interviewTransport";

// Re-export for external use
export type { InterviewMode };
export { resolveModeSelection };

// ============================================
// Types
// ============================================

interface LangGraphMessage {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
}

interface UseInterviewOptions {
  initialMessage?: string;
  initialMode?: InterviewMode;
}

interface UseInterviewReturn {
  messages: UIMessage[];
  sendMessage: (params: { text: string }) => Promise<void>;
  status: string;
  isLoading: boolean;
  sessionId: string;
  mode: InterviewMode;
  setMode: (mode: InterviewMode) => void;
  pendingModeSwitch?: InterviewMode;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Convert internal message to UIMessage format
 */
function toUIMessage(msg: LangGraphMessage): UIMessage {
  return {
    id: msg.id,
    role: msg.role as "user" | "assistant",
    parts: [
      {
        type: "text" as const,
        text: msg.content,
      },
    ],
    content: msg.content,
    createdAt: new Date(),
  } as UIMessage;
}

// ============================================
// Hook Implementation
// ============================================

export function useInterview(options?: UseInterviewOptions): UseInterviewReturn {
  const { addToast } = useToast();
  const [sessionId] = useState(() => nanoid());

  // Domain state (managed by reducer)
  const [domainState, dispatch] = useReducer(
    interviewEventReducer,
    options?.initialMode ?? "traditional",
    createInitialState,
  );

  // UI state (messages, not in reducer because they're accumulated differently)
  const [internalMessages, setInternalMessages] = useState<LangGraphMessage[]>([]);
  const [hasSubmittedTurn, setHasSubmittedTurn] = useState(false);

  // Transport controller (singleton per hook instance)
  const transportRef = useRef(new InterviewTransportController());

  // Store sync
  const setProfile = useInterviewStore((s) => s.setProfile);
  const setOutline = useInterviewStore((s) => s.setOutline);
  const setCourseId = useInterviewStore((s) => s.setCourseId);
  const setIsOutlineLoading = useInterviewStore((s) => s.setIsOutlineLoading);
  const setInterviewCompleted = useInterviewStore((s) => s.setInterviewCompleted);

  // Sync domain state to store
  useEffect(() => {
    if (domainState.courseId) {
      setCourseId(domainState.courseId);
    }
  }, [domainState.courseId, setCourseId]);

  useEffect(() => {
    setProfile(domainState.profile);
  }, [domainState.profile, setProfile]);

  useEffect(() => {
    if (domainState.outline) {
      setOutline(domainState.outline);
    }
  }, [domainState.outline, setOutline]);

  useEffect(() => {
    setIsOutlineLoading(domainState.isOutlineLoading);
  }, [domainState.isOutlineLoading, setIsOutlineLoading]);

  useEffect(() => {
    setInterviewCompleted(domainState.interviewCompleted);
  }, [domainState.interviewCompleted, setInterviewCompleted]);

  // Mode selection (UI action, not an event)
  const [pendingModeSwitch, setPendingModeSwitch] = useState<InterviewMode | undefined>(undefined);

  const setMode = (requestedMode: InterviewMode) => {
    const resolved = resolveModeSelection({
      currentMode: domainState.effectiveMode,
      requestedMode,
      hasSubmittedTurn,
    });

    // If immediate switch (no turn submitted yet)
    if (resolved.effectiveMode !== domainState.effectiveMode) {
      dispatch({
        type: "mode.switch",
        data: {
          requested: resolved.effectiveMode,
          effectiveFromTurn: 0,
        },
      });
      setPendingModeSwitch(undefined);
    } else {
      // Pending switch (will be confirmed by server)
      setPendingModeSwitch(resolved.pendingModeSwitch);
    }
  };

  // Convert to UIMessage format
  const messages: UIMessage[] = internalMessages
    .filter((m): m is LangGraphMessage => m !== null && m.role !== "tool")
    .map(toUIMessage);

  // Send message
  const sendMessage = async (params: { text: string }) => {
    const content = params.text;
    const modeSwitchRequested = pendingModeSwitch;

    // Mark as submitted
    setHasSubmittedTurn(true);

    // Add user message
    const userMessage: LangGraphMessage = {
      id: nanoid(),
      role: "user",
      content,
    };
    setInternalMessages((prev) => [...prev, userMessage]);

    try {
      // Use transport
      const result = await transportRef.current.send({
        message: content,
        threadId: sessionId,
        courseId: domainState.courseId,
        mode: domainState.effectiveMode,
        modeSwitchRequested,
      });

      // Update courseId if provided
      if (result.courseId) {
        setCourseId(result.courseId);
      }

      // Process events
      let currentAIMessage: LangGraphMessage | null = null;

      for await (const event of result.events) {
        // Dispatch to reducer for domain state updates
        dispatch(event);

        // Handle message accumulation (UI concern, not domain)
        if (event.type === "message") {
          const msg = event.data;

          if (msg.role === "assistant") {
            if (!currentAIMessage) {
              currentAIMessage = {
                id: nanoid(),
                role: "assistant",
                content: msg.content,
              };
              setInternalMessages((prev) => [...prev, currentAIMessage!]);
            } else {
              // Stream append
              const contentToAdd = msg.content;
              const messageId = currentAIMessage.id;
              setInternalMessages((prev) =>
                prev.map((m) =>
                  m.id === messageId ? { ...m, content: m.content + contentToAdd } : m,
                ),
              );
              currentAIMessage.content += contentToAdd;
            }
          }
        }

        // Clear pending mode switch when confirmed
        if (event.type === "mode.switch") {
          setPendingModeSwitch(undefined);
        }
      }
    } catch (error) {
      console.error("[Interview] Error:", error);

      // Dispatch error event
      dispatch({
        type: "error",
        data: { message: "发生错误" },
      });

      // Show toast
      parseApiError(error).then(({ message }) => {
        addToast(message, "error");
      });
    }
  };

  // Auto-send initial message
  const sentInitialRef = useRef(false);
  const initialMessageRef = useRef(options?.initialMessage);
  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;

  useEffect(() => {
    initialMessageRef.current = options?.initialMessage;
  }, [options?.initialMessage]);

  useEffect(() => {
    const msg = initialMessageRef.current;
    if (msg && !sentInitialRef.current) {
      sentInitialRef.current = true;
      requestAnimationFrame(() => {
        sendMessageRef.current({ text: msg });
      });
    }
  }, []);

  const isLoading = domainState.status === "submitted" || domainState.status === "streaming";

  return {
    messages,
    sendMessage,
    status: domainState.status,
    isLoading,
    sessionId,
    mode: domainState.effectiveMode,
    setMode,
    pendingModeSwitch,
  };
}
