/**
 * Interview State - LangGraph State Utilities
 *
 * 提供状态相关的类型和工具函数
 * 注意：状态定义在 graph.ts 中使用 StateSchema API
 */

import { AIMessage, type BaseMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";

// ============================================
// Types（从 graph.ts 重新导出）
// ============================================

// 注意：InterviewState 类型现在从 graph.ts 导出
// 这里只提供辅助类型和工具函数

export type InterviewStatus = "collecting" | "ready" | "completed";

export interface Chapter {
  title: string;
  description?: string;
  topics?: string[];
  difficulty?: "beginner" | "intermediate" | "advanced";
  estimatedMinutes?: number;
}

export interface Outline {
  title: string;
  description?: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  estimatedMinutes: number;
  chapters: Chapter[];
}

// ============================================
// Message Utilities
// ============================================

/**
 * 创建用户消息
 */
export function createHumanMessage(content: string): HumanMessage {
  return new HumanMessage(content);
}

/**
 * 创建系统消息
 */
export function createSystemMessage(content: string): SystemMessage {
  return new SystemMessage(content);
}

/**
 * 创建 AI 消息
 */
export function createAIMessage(content: string): AIMessage {
  return new AIMessage(content);
}

/**
 * 判断是否为 AI 消息
 */
export function isAIMessage(message: BaseMessage): message is AIMessage {
  return message._getType() === "ai";
}

// ============================================
// State Utilities
// ============================================

/**
 * 计算当前阶段
 */
export function computePhase(state: {
  goal: string | null;
  background: string | null;
  outcome: string | null;
  interviewStatus: InterviewStatus;
}): "collecting_goal" | "collecting_background" | "collecting_outcome" | "ready" | "completed" {
  if (state.interviewStatus === "completed") return "completed";
  if (!state.goal) return "collecting_goal";
  if (!state.background) return "collecting_background";
  if (!state.outcome) return "collecting_outcome";
  return "ready";
}

/**
 * 判断是否收集完成
 */
export function isProfileComplete(state: {
  goal: string | null;
  background: string | null;
  outcome: string | null;
}): boolean {
  return !!(state.goal && state.background && state.outcome);
}
