/**
 * useInterview - LangGraph 版本访谈 Hook
 *
 * 2026 架构：
 * - 使用 LangGraph StateGraph
 * - 监听 updateProfile 和 confirmOutline 工具结果
 * - 工具返回数据直接更新 store
 */

import type { UIMessage } from "ai";
import { nanoid } from "nanoid";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { parseApiError } from "@/lib/api/client";
import { type LearningLevel, type OutlineData, useInterviewStore } from "@/stores/interview";
import { parseSseLine, type StreamEnvelopeEvent } from "./streamEnvelope";

// ============================================
// Types
// ============================================

interface TraditionalStatePatch {
  mode: "traditional";
  profile: {
    goal?: string | null;
    background?: string | null;
    outcome?: string | null;
  };
}

interface IntelligentStatePatch {
  mode: "intelligent";
  signalsPatch: Record<string, unknown>;
  stopScore?: number;
}

interface LangGraphMessage {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
}

function isLearningLevel(value: unknown): value is LearningLevel {
  return (
    value === "none" || value === "beginner" || value === "intermediate" || value === "advanced"
  );
}

interface UseInterviewOptions {
  initialMessage?: string;
  initialMode?: InterviewMode;
}

export type InterviewMode = "traditional" | "intelligent";

interface ModeSelectionInput {
  currentMode: InterviewMode;
  requestedMode: InterviewMode;
  hasSubmittedTurn: boolean;
}

interface ModeSelectionResult {
  currentMode: InterviewMode;
  modeSwitchRequested?: InterviewMode;
}

interface BuildInterviewRequestPayloadInput {
  message: string;
  threadId: string;
  courseId: string | null;
  mode: InterviewMode;
  modeSwitchRequested?: InterviewMode;
}

export function resolveModeSelection(input: ModeSelectionInput): ModeSelectionResult {
  if (input.requestedMode === input.currentMode) {
    return { currentMode: input.currentMode };
  }

  if (!input.hasSubmittedTurn) {
    return { currentMode: input.requestedMode };
  }

  return {
    currentMode: input.currentMode,
    modeSwitchRequested: input.requestedMode,
  };
}

export function buildInterviewRequestPayload(input: BuildInterviewRequestPayloadInput) {
  return {
    message: input.message,
    threadId: input.threadId,
    courseId: input.courseId,
    mode: input.mode,
    ...(input.modeSwitchRequested ? { modeSwitchRequested: input.modeSwitchRequested } : {}),
  };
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

  // 内部消息状态（LangGraph 格式）
  const [internalMessages, setInternalMessages] = useState<LangGraphMessage[]>([]);
  const [status, setStatus] = useState<"idle" | "submitted" | "streaming" | "error">("idle");
  const [mode, setModeState] = useState<InterviewMode>(options?.initialMode ?? "traditional");
  const [pendingModeSwitch, setPendingModeSwitch] = useState<InterviewMode | undefined>(undefined);
  const [hasSubmittedTurn, setHasSubmittedTurn] = useState(false);

  // Store
  const setProfile = useInterviewStore((s) => s.setProfile);
  const setOutline = useInterviewStore((s) => s.setOutline);
  const setCourseId = useInterviewStore((s) => s.setCourseId);
  const setIsOutlineLoading = useInterviewStore((s) => s.setIsOutlineLoading);
  const setInterviewCompleted = useInterviewStore((s) => s.setInterviewCompleted);

  // Refs
  const courseIdRef = useRef<string | null>(null);
  const courseId = useInterviewStore((s) => s.courseId);

  useEffect(() => {
    courseIdRef.current = courseId;
  }, [courseId]);

  const setMode = (requestedMode: InterviewMode) => {
    const resolved = resolveModeSelection({
      currentMode: mode,
      requestedMode,
      hasSubmittedTurn,
    });
    setModeState(resolved.currentMode);
    setPendingModeSwitch(resolved.modeSwitchRequested);
  };

  // 转换为 UIMessage 格式（兼容前端）
  const messages: UIMessage[] = internalMessages
    .filter((m): m is LangGraphMessage => m !== null && m.role !== "tool")
    .map(toUIMessage);

  // 发送消息
  const sendMessage = async (params: { text: string }) => {
    const content = params.text;
    const modeSwitchRequested = pendingModeSwitch;
    setStatus("submitted");
    setHasSubmittedTurn(true);

    // 添加用户消息
    const userMessage: LangGraphMessage = {
      id: nanoid(),
      role: "user",
      content,
    };
    setInternalMessages((prev) => [...prev, userMessage]);

    try {
      const response = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          buildInterviewRequestPayload({
            message: content,
            threadId: sessionId,
            courseId: courseIdRef.current,
            mode,
            modeSwitchRequested,
          }),
        ),
      });

      // 获取 courseId
      const newCourseId = response.headers.get("X-Course-Id");
      if (newCourseId) {
        setCourseId(newCourseId);
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      setStatus("streaming");

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("No response body");
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let currentAIMessage: LangGraphMessage | null = null;
      const seenEventIds = new Set<string>();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim() || !line.startsWith("data: ")) continue;

          try {
            const event = parseSseLine(line, seenEventIds) as StreamEnvelopeEvent | null;
            if (!event) continue;

            switch (event.type) {
              case "message": {
                const msg = event.data as { role: string; content: string };

                if (msg.role === "assistant") {
                  if (!currentAIMessage) {
                    currentAIMessage = {
                      id: nanoid(),
                      role: "assistant",
                      content: msg.content,
                    };
                    setInternalMessages((prev) => [...prev, currentAIMessage!]);
                  } else if (currentAIMessage) {
                    // 流式追加内容（再次检查避免竞态条件）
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
                break;
              }

              case "state.patch": {
                const patch = event.data as TraditionalStatePatch | IntelligentStatePatch;
                if (patch.mode === "traditional") {
                  const profilePatch = patch.profile;
                  const nextProfile: {
                    goal?: string | null;
                    background?: LearningLevel;
                    outcome?: string | null;
                  } = {};

                  if (profilePatch.goal === null || typeof profilePatch.goal === "string") {
                    nextProfile.goal = profilePatch.goal;
                  }
                  if (isLearningLevel(profilePatch.background)) {
                    nextProfile.background = profilePatch.background;
                  }
                  if (profilePatch.outcome === null || typeof profilePatch.outcome === "string") {
                    nextProfile.outcome = profilePatch.outcome;
                  }

                  if (Object.keys(nextProfile).length > 0) {
                    setProfile(nextProfile);
                  }
                }
                break;
              }

              case "state_update": {
                const payload = event.data as {
                  goal?: string | null;
                  background?: string | null;
                  outcome?: string | null;
                  outline?: OutlineData;
                  interviewStatus?: string;
                };

                if (payload && typeof payload === "object") {
                  const nextProfile: {
                    goal?: string | null;
                    background?: LearningLevel;
                    outcome?: string | null;
                  } = {};

                  if (payload.goal === null || typeof payload.goal === "string") {
                    nextProfile.goal = payload.goal;
                  }
                  if (isLearningLevel(payload.background)) {
                    nextProfile.background = payload.background;
                  }
                  if (payload.outcome === null || typeof payload.outcome === "string") {
                    nextProfile.outcome = payload.outcome;
                  }

                  if (Object.keys(nextProfile).length > 0) {
                    setProfile(nextProfile);
                  }

                  if (payload.outline) {
                    setOutline(payload.outline);
                  }
                  if (payload.interviewStatus === "completed") {
                    setInterviewCompleted(true);
                    setIsOutlineLoading(false);
                  }
                }
                break;
              }

              case "outline.preview": {
                const payload = event.data as { outline?: OutlineData };
                if (payload?.outline) {
                  setOutline(payload.outline);
                }
                break;
              }

              case "mode.switch": {
                const switchData = event.data as {
                  requested: InterviewMode;
                  effectiveFromTurn: number;
                };
                setModeState(switchData.requested);
                setPendingModeSwitch(undefined);
                break;
              }
              case "done": {
                setStatus("idle");
                currentAIMessage = null;
                break;
              }

              case "error": {
                const error = event.data as { message: string };
                addToast(error.message || "发生错误", "error");
                setStatus("error");
                break;
              }
            }
          } catch (e) {
            console.error("[Interview] Parse error:", e);
          }
        }
      }

      setStatus("idle");
      if (modeSwitchRequested) {
        setModeState(modeSwitchRequested);
      }
      setPendingModeSwitch(undefined);
    } catch (error) {
      console.error("[Interview] Error:", error);
      parseApiError(error).then(({ message }) => {
        addToast(message, "error");
      });
      setStatus("error");
    }
  };

  // 自动发送初始消息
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

  const isLoading = status === "submitted" || status === "streaming";

  return {
    messages,
    sendMessage,
    status,
    isLoading,
    sessionId,
    mode,
    setMode,
    pendingModeSwitch,
  };
}
