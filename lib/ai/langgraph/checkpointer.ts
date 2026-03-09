/**
 * LangGraph Checkpointer - PostgreSQL 持久化配置
 *
 * 提供检查点持久化，支持：
 * - 会话状态恢复
 * - 多设备同步
 * - Human-in-the-Loop
 */

import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";

// ============================================
// Checkpointer Singleton
// ============================================

let checkpointerInstance: PostgresSaver | null = null;

/**
 * 获取 Checkpointer 实例
 *
 * 使用单例模式避免重复创建连接
 */
export async function getCheckpointer(): Promise<PostgresSaver> {
  if (checkpointerInstance) {
    return checkpointerInstance;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL not configured");
  }

  checkpointerInstance = new PostgresSaver(connectionString);

  // 初始化数据库表（幂等操作）
  await checkpointerInstance.setup();

  return checkpointerInstance;
}

/**
 * 重置 Checkpointer（用于测试）
 */
export function resetCheckpointer(): void {
  checkpointerInstance = null;
}

/**
 * 创建配置对象
 *
 * @param threadId - 会话标识符
 * @returns LangGraph 配置对象
 */
export function createThreadConfig(threadId: string) {
  return {
    configurable: {
      thread_id: threadId,
    },
  };
}
