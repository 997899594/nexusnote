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

interface UpdateProfileOutput {
  success: boolean;
  profile?: {
    goal: string | null;
    background: LearningLevel;
    outcome: string | null;
  };
  error?: string;
}

interface ConfirmOutlineOutput {
  success: boolean;
  outline?: OutlineData;
  error?: string;
}

interface LangGraphMessage {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
}

interface UseInterviewOptions {
  initialMessage?: string;
}

interface UseInterviewReturn {
  messages: UIMessage[];
  sendMessage: (params: { text: string }) => void;
  status: string;
  isLoading: boolean;
  sessionId: string;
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

  // 转换为 UIMessage 格式（兼容前端）
  const messages: UIMessage[] = internalMessages.filter((m) => m.role !== "tool").map(toUIMessage);

  // 发送消息
  const sendMessage = async (params: { text: string }) => {
    const content = params.text;
    setStatus("submitted");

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
        body: JSON.stringify({
          message: content,
          threadId: sessionId,
          courseId: courseIdRef.current,
        }),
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

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim() || !line.startsWith("data: ")) continue;

          try {
            const event = parseSseLine(line) as StreamEnvelopeEvent | null;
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
                  } else {
                    // 流式追加内容
                    const contentToAdd = msg.content;
                    setInternalMessages((prev) =>
                      prev.map((m) =>
                        m.id === currentAIMessage!.id
                          ? { ...m, content: m.content + contentToAdd }
                          : m,
                      ),
                    );
                    currentAIMessage.content += contentToAdd;
                  }
                }
                break;
              }

              case "tool_result": {
                const result = event.data as {
                  toolName: string;
                  result: UpdateProfileOutput | ConfirmOutlineOutput;
                };

                if (result.toolName === "updateProfile") {
                  const profileResult = result.result as UpdateProfileOutput;
                  if (profileResult.success && profileResult.profile) {
                    setProfile({
                      goal: profileResult.profile.goal,
                      background: profileResult.profile.background,
                      outcome: profileResult.profile.outcome,
                    });
                  }
                } else if (result.toolName === "confirmOutline") {
                  const outlineResult = result.result as ConfirmOutlineOutput;
                  if (outlineResult.success && outlineResult.outline) {
                    setOutline(outlineResult.outline);
                    setInterviewCompleted(true);
                    setIsOutlineLoading(false);
                  }
                }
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
  };
}
