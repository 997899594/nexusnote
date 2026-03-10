/**
 * useInterview - AI SDK + Reducer Architecture
 *
 * 2026 重构架构：
 * - 前端：AI SDK useChat 消费流
 * - 后端：LangGraph 输出 AI SDK 格式
 * - Reducer：处理自定义数据（mode.switch, state.patch 等）
 *
 * 符合"AI SDK 一把梭"原则
 */

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { nanoid } from "nanoid";
import { useEffect, useReducer, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import type { StreamEvent } from "@/lib/ai/runtime/contracts";
import { useInterviewStore } from "@/stores/interview";
import {
  createInitialState,
  type InterviewMode,
  interviewEventReducer,
  resolveModeSelection,
} from "./interviewEventReducer";

// Re-export for external use
export type { InterviewMode };
export { resolveModeSelection };

// ============================================
// Types
// ============================================

interface UseInterviewOptions {
  initialMessage?: string;
  initialMode?: InterviewMode;
}

interface UseInterviewReturn {
  messages: ReturnType<typeof useChat>["messages"];
  sendMessage: (params: { text: string }) => Promise<void>;
  status: string;
  isLoading: boolean;
  sessionId: string;
  mode: InterviewMode;
  setMode: (mode: InterviewMode) => void;
  pendingModeSwitch?: InterviewMode;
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

  // UI state
  const [hasSubmittedTurn, setHasSubmittedTurn] = useState(false);
  const [pendingModeSwitch, setPendingModeSwitch] = useState<InterviewMode | undefined>(undefined);

  // Store sync
  const setProfile = useInterviewStore((s) => s.setProfile);
  const setOutline = useInterviewStore((s) => s.setOutline);
  const setCourseId = useInterviewStore((s) => s.setCourseId);
  const setIsOutlineLoading = useInterviewStore((s) => s.setIsOutlineLoading);
  const setInterviewCompleted = useInterviewStore((s) => s.setInterviewCompleted);
  const courseId = useInterviewStore((s) => s.courseId);

  // Refs for stable references
  const courseIdRef = useRef<string | null>(null);
  const modeRef = useRef(domainState.effectiveMode);
  const pendingModeSwitchRef = useRef(pendingModeSwitch);

  useEffect(() => {
    courseIdRef.current = courseId;
  }, [courseId]);

  useEffect(() => {
    modeRef.current = domainState.effectiveMode;
  }, [domainState.effectiveMode]);

  useEffect(() => {
    pendingModeSwitchRef.current = pendingModeSwitch;
  }, [pendingModeSwitch]);

  // AI SDK useChat
  const chat = useChat({
    id: sessionId,
    transport: new DefaultChatTransport({
      api: "/api/interview",
      body: () => ({
        threadId: sessionId,
        courseId: courseIdRef.current,
        mode: modeRef.current,
        modeSwitchRequested: pendingModeSwitchRef.current,
      }),
    }),
    onData: (dataPart) => {
      // 处理自定义数据事件 (data-interview)
      if (dataPart.type === "data-interview") {
        const eventData = dataPart.data as StreamEvent;
        // 分发到 reducer
        dispatch(eventData);

        // 清除 pending mode switch（当收到确认时）
        if (eventData.type === "mode.switch") {
          setPendingModeSwitch(undefined);
        }
      }
    },
    onError: (error: Error) => {
      console.error("[Interview] Error:", error);
      addToast(error.message || "发生错误", "error");

      // 分发错误事件
      dispatch({
        type: "error",
        data: { message: error.message || "发生错误" },
      });
    },
    onFinish: () => {
      // 流结束
      dispatch({ type: "done" });
    },
  });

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

  // Mode selection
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

  // Send message wrapper
  const sendMessage = async (params: { text: string }) => {
    setHasSubmittedTurn(true);
    chat.sendMessage({ text: params.text });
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

  return {
    messages: chat.messages,
    sendMessage,
    status: domainState.status,
    isLoading: chat.status === "submitted" || chat.status === "streaming",
    sessionId,
    mode: domainState.effectiveMode,
    setMode,
    pendingModeSwitch,
  };
}
