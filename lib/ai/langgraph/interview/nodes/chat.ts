/**
 * Chat Node - LLM 对话节点
 *
 * 职责：
 * 1. 构建系统提示（基于当前阶段）
 * 2. 调用 LLM 生成响应
 * 3. 返回 AI 消息
 *
 * 改进：
 * - 复用 langchainProvider 单例，避免重复创建实例
 * - 从外部注入提示词，支持定制
 * - 添加错误边界，防止单点故障中断整个图
 */

import { AIMessage, SystemMessage } from "@langchain/core/messages";
import type { StructuredToolInterface } from "@langchain/core/tools";
import type { InterviewState } from "../graph";
import { langchainProvider } from "../provider";
import { computePhase } from "../state";

// ============================================
// Types
// ============================================

export interface ChatNodeConfig {
  /** 温度 */
  temperature?: number;
}

export interface PromptConfig {
  /** 系统提示词 */
  systemPrompt: string;
  /** 阶段提示词生成函数 */
  getPhasePrompt: (
    phase: string,
    state: { goal: string | null; background: string | null; outcome: string | null },
  ) => string;
}

// 默认提示词配置（可从外部注入）
const DEFAULT_PROMPT_CONFIG: PromptConfig = {
  systemPrompt: `你是 NexusNote 的课程规划师，帮助用户创建个性化学习计划。

## 收集信息（按顺序）

1. **goal** - 学习目标：用户想学什么？
2. **background** - 基础水平：none（零基础）/ beginner（初学）/ intermediate（中级）/ advanced（高级）
3. **outcome** - 期望成果：学完后能达到什么状态？

## 工具用法

- **updateProfile**: 收集到任一指标时立即调用，更新用户画像
- **confirmOutline**: 三个指标收集完成后调用，生成课程大纲
  - 用户提出修改建议时再次调用，更新大纲

## 对话风格

像朋友聊天，简洁自然，每轮只问一个问题。`,
  getPhasePrompt: (
    phase: string,
    state: { goal: string | null; background: string | null; outcome: string | null },
  ): string => {
    if (phase === "ready") {
      return "三个指标已收集完成。立即调用 confirmOutline 生成课程大纲。";
    }

    if (phase === "completed") {
      return "大纲已确认。根据用户反馈调整，调用 confirmOutline 更新大纲。";
    }

    const missing: string[] = [];
    if (!state?.goal) missing.push("学习目标 (goal)");
    if (!state?.background) missing.push("基础水平 (background)");
    if (!state?.outcome) missing.push("期望成果 (outcome)");

    return `当前阶段：${phase}
缺少信息：${missing.join("、")}
提问后调用 updateProfile 更新画像。`;
  },
};

// ============================================
// Chat Node Factory
// ============================================

/**
 * 创建带工具绑定的 Chat 节点
 *
 * @param tools - 工具列表
 * @param config - 配置选项
 * @param promptConfig - 提示词配置（可选，支持外部注入）
 * @returns 节点函数
 */
export function createChatNodeWithTools(
  tools: StructuredToolInterface[],
  config: ChatNodeConfig = {},
  promptConfig: PromptConfig = DEFAULT_PROMPT_CONFIG,
) {
  const { temperature = 0.7 } = config;
  const { systemPrompt, getPhasePrompt } = promptConfig;

  return async function chatNodeWithTools(state: InterviewState): Promise<Partial<InterviewState>> {
    try {
      // 检查 provider 是否已配置
      if (!langchainProvider.isConfigured()) {
        throw new Error("LangChain Provider not initialized. Set AI_302_API_KEY.");
      }

      // 计算 current phase
      const phase = computePhase(state);

      // 构建动态指令
      const dynamicPrompt = getPhasePrompt(phase, {
        goal: state.goal,
        background: state.background,
        outcome: state.outcome,
      });

      // 完整系统提示
      const fullSystemPrompt = `${systemPrompt}\n\n${dynamicPrompt}`;

      // 复用单例模型
      const model = langchainProvider.getChatModel(temperature);

      // 绑定工具
      const modelWithTools = model.bindTools(tools);

      // 准备消息
      const messages = [new SystemMessage(fullSystemPrompt), ...state.messages];

      // 如果是 ready 阶段，强制调用 confirmOutline
      if (phase === "ready") {
        const response = await modelWithTools.invoke(messages, {
          tool_choice: { type: "function", function: { name: "confirmOutline" } },
        });
        return { messages: [response] };
      }

      // 调用 LLM
      const response = await modelWithTools.invoke(messages);

      return { messages: [response] };
    } catch (error) {
      console.error("[ChatNodeWithTools] Error:", error);
      // 错误边界：返回错误消息，不中断图
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return {
        messages: [new AIMessage(`[系统错误] AI 响应失败: ${errorMessage}`)],
      };
    }
  };
}

/**
 * 创建基础 Chat 节点（无工具）
 *
 * @param config - 配置选项
 * @param promptConfig - 提示词配置
 * @returns 节点函数
 */
export function createChatNode(
  config: ChatNodeConfig = {},
  promptConfig: PromptConfig = DEFAULT_PROMPT_CONFIG,
) {
  const { temperature = 0.7 } = config;
  const { systemPrompt, getPhasePrompt } = promptConfig;

  return async function chatNode(state: InterviewState): Promise<Partial<InterviewState>> {
    try {
      if (!langchainProvider.isConfigured()) {
        throw new Error("LangChain Provider not initialized. Set AI_302_API_KEY.");
      }

      const phase = computePhase(state);
      const dynamicPrompt = getPhasePrompt(phase, {
        goal: state.goal,
        background: state.background,
        outcome: state.outcome,
      });
      const fullSystemPrompt = `${systemPrompt}\n\n${dynamicPrompt}`;

      const model = langchainProvider.getChatModel(temperature);
      const messages = [new SystemMessage(fullSystemPrompt), ...state.messages];
      const response = await model.invoke(messages);

      return { messages: [response] };
    } catch (error) {
      console.error("[ChatNode] Error:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return {
        messages: [new AIMessage(`[系统错误] AI 响应失败: ${errorMessage}`)],
      };
    }
  };
}
