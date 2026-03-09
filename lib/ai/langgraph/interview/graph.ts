/**
 * Interview Graph - LangGraph StateGraph 定义
 *
 * 流程：
 * 1. 用户发送消息 → chat 节点
 * 2. chat 节点生成响应（可能调用工具）
 * 3. 路由判断：
 *    - 有工具调用 → tools 节点
 *    - 无工具调用 → END
 * 4. tools 节点执行工具 → 返回 chat 节点
 *
 * 改进：
 * - 支持 PostgreSQL 检查点持久化
 * - 复用 langchainProvider 单例
 * - 提示词外部注入
 * - 错误边界保护
 *
 * v1.2.0 更新：
 * - 使用 StateSchema API 替代 Annotation API
 */

import type { BaseMessage } from "@langchain/core/messages";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { END, MemorySaver, StateGraph, StateSchema } from "@langchain/langgraph";
import { z } from "zod";
import { createChatNodeWithTools, type PromptConfig } from "./nodes/chat";
import { shouldRoute } from "./nodes/router";
import { createToolNode } from "./nodes/tools";
import type { InterviewStatus, Outline } from "./state";
import { createInterviewTools, type InterviewToolContext } from "./tools";

// ============================================
// State Schema (v1.2.0 API)
// ============================================

/**
 * Interview State Schema
 *
 * 使用 LangGraph v1.2.0 的 StateSchema API 定义状态
 */
const InterviewStateSchema = new StateSchema({
  goal: z.string().nullable(),
  background: z.string().nullable(),
  outcome: z.string().nullable(),
  messages: z.array(z.custom<BaseMessage>()),
  outline: z.custom<Outline>().nullable(),
  interviewStatus: z.custom<InterviewStatus>(),
});

export type InterviewState = typeof InterviewStateSchema.State;

// ============================================
// Graph Factory
// ============================================

export interface GraphConfig {
  /** 是否启用持久化（默认: false，使用内存） */
  enablePersistence?: boolean;
  /** 提示词配置 */
  promptConfig?: PromptConfig;
  /** 温度 */
  temperature?: number;
}

/**
 * 创建 Interview Graph
 *
 * @param ctx - 工具上下文
 * @param config - 可选配置
 * @returns 编译后的 StateGraph
 */
export function createInterviewGraph(ctx: InterviewToolContext, config: GraphConfig = {}) {
  const { promptConfig, temperature = 0.7 } = config;

  // 创建工具
  const tools = createInterviewTools(ctx);
  const toolArray: StructuredToolInterface[] = [tools.updateProfile, tools.confirmOutline];

  // 创建节点
  const chatNode = createChatNodeWithTools(toolArray, { temperature }, promptConfig);
  const toolNode = createToolNode(ctx);

  // 创建 StateGraph
  const workflow = new StateGraph(InterviewStateSchema)
    // 添加节点
    .addNode("chat", chatNode)
    .addNode("tools", toolNode)

    // 设置入口点
    .addEdge("__start__", "chat")

    // 条件边：chat → tools 或 END
    .addConditionalEdges("chat", shouldRoute, {
      tools: "tools",
      end: END,
    })

    // 工具执行后返回 chat
    .addEdge("tools", "chat");

  // 编译（默认使用内存存储）
  return workflow.compile({
    checkpointer: new MemorySaver(),
  });
}

/**
 * 创建 Interview Graph（带 PostgreSQL 持久化）
 *
 * @param ctx - 工具上下文
 * @param checkpointer - PostgreSQL checkpointer（从 getCheckpointer 获取）
 * @param config - 可选配置
 * @returns 编译后的 StateGraph
 */
export function createInterviewGraphWithPersistence(
  ctx: InterviewToolContext,
  checkpointer: {
    getTuple: (config: unknown) => Promise<unknown>;
    put: (config: unknown, checkpoint: unknown, metadata: unknown) => Promise<unknown>;
  },
  config: GraphConfig = {},
) {
  const { promptConfig, temperature = 0.7 } = config;

  // 创建工具
  const tools = createInterviewTools(ctx);
  const toolArray: StructuredToolInterface[] = [tools.updateProfile, tools.confirmOutline];

  // 创建节点
  const chatNode = createChatNodeWithTools(toolArray, { temperature }, promptConfig);
  const toolNode = createToolNode(ctx);

  // 创建 StateGraph
  const workflow = new StateGraph(InterviewStateSchema)
    .addNode("chat", chatNode)
    .addNode("tools", toolNode)
    .addEdge("__start__", "chat")
    .addConditionalEdges("chat", shouldRoute, {
      tools: "tools",
      end: END,
    })
    .addEdge("tools", "chat");

  return workflow.compile({ checkpointer: checkpointer as any });
}

// ============================================
// Graph Execution Helpers
// ============================================

/**
 * 流式执行 Graph
 *
 * @param graph - 编译后的 graph
 * @param input - 输入状态
 * @param config - 配置（包含 thread_id）
 * @returns AsyncGenerator
 */
export async function* streamGraph(
  graph: ReturnType<typeof createInterviewGraph>,
  input: Partial<InterviewState>,
  config: { configurable: { thread_id: string } },
) {
  const stream = await graph.stream(input, {
    ...config,
    streamMode: "values",
  });

  for await (const event of stream) {
    yield event;
  }
}

/**
 * 获取 Graph 状态
 *
 * @param graph - 编译后的 graph
 * @param config - 配置（包含 thread_id）
 * @returns 当前状态
 */
export async function getGraphState(
  graph: ReturnType<typeof createInterviewGraph>,
  config: { configurable: { thread_id: string } },
) {
  return graph.getState(config);
}
