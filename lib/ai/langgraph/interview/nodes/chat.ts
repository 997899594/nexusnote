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

## 核心原则

**像朋友聊天，不是填表格**：
- 自然对话，理解用户的真实意图
- 用户说"没有"通常是回答"基础水平"，不是"学习目标"
- 从对话上下文中推断信息，不要机械地问问题
- 用户表达困惑或不耐烦时，立即调整策略

## 需要了解的信息

1. **goal** - 学习目标：用户想学什么？
   - 示例："我想学习 AI 产品经理" → goal = "AI 产品经理"
   - 通常从第一句话就能知道

2. **background** - 基础水平：none（零基础）/ beginner（初学）/ intermediate（中级）/ advanced（高级）
   - 示例对话：
     - 你："你之前有接触过吗？"
     - 用户："没有" → background = "none"
   - 用户说"没有"、"零基础"、"没水平" → background = "none"

3. **outcome** - 期望成果：学完后想做什么？
   - 如果用户说"当产品经理"、"找工作"、"转行" → outcome 就是这个
   - 如果用户不理解或不耐烦，根据 goal 推断一个合理的 outcome

## 常见错误（必须避免）

❌ 把用户的"没有"理解成学习目标
❌ 重复问已经问过的问题
❌ 用户不耐烦时继续机械地问问题
❌ 说"你的学习目标是'没有'"这种荒谬的话

## 工具用法

- **updateProfile**: 收集到任一信息时立即调用
  - 示例：用户说"没有" → 调用 updateProfile({ background: "none" })
- **confirmOutline**: 有足够信息时调用生成大纲（不需要三个都齐全）

## 对话风格

- 简洁、自然、友好
- 每轮只问一个问题
- 理解用户的真实意图
- 不要像机器人`,
  getPhasePrompt: (
    phase: string,
    state: { goal: string | null; background: string | null; outcome: string | null },
  ): string => {
    if (phase === "ready") {
      return "信息已足够。立即调用 confirmOutline 生成课程大纲。";
    }

    if (phase === "completed") {
      return "大纲已确认。根据用户反馈调整，调用 confirmOutline 更新大纲。";
    }

    const missing: string[] = [];
    if (!state?.goal) missing.push("学习目标");
    if (!state?.background) missing.push("基础水平");
    if (!state?.outcome) missing.push("期望成果");

    // 如果只缺 outcome，可以推断
    if (missing.length === 1 && missing[0] === "期望成果") {
      return `只缺期望成果。如果用户不理解或不耐烦，根据 goal="${state.goal}" 推断一个合理的 outcome（比如"掌握 ${state.goal} 的核心技能"），然后调用 updateProfile 和 confirmOutline。`;
    }

    return `还需要了解：${missing.join("、")}
当前已知：goal="${state.goal ?? "未知"}", background="${state.background ?? "未知"}", outcome="${state.outcome ?? "未知"}"
自然地提问，理解用户真实意图。如果用户困惑或不耐烦，换个问法或推断。
提问后立即调用 updateProfile 更新画像。`;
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
