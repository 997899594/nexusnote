/**
 * AI SDK UIMessageStream 辅助工具
 *
 * 简化从 LangGraph 事件流到 AI SDK UIMessageStream 的转换
 */

import type { UIMessageStreamWriter } from "ai";
import type { StreamEvent } from "@/lib/ai/runtime/contracts";

/**
 * 文本流管理器 - 自动处理 text-start/text-delta 序列
 */
export class TextStreamManager {
  private messageId: string;
  private started = false;
  private writer: UIMessageStreamWriter;

  constructor(writer: UIMessageStreamWriter, messageId: string) {
    this.writer = writer;
    this.messageId = messageId;
  }

  /**
   * 写入文本块 - 自动处理 text-start
   */
  writeText(delta: string): void {
    if (!this.started) {
      this.writer.write({
        type: "text-start",
        id: this.messageId,
      });
      this.started = true;
    }

    this.writer.write({
      type: "text-delta",
      delta,
      id: this.messageId,
    });
  }

  /**
   * 完成文本流
   */
  finish(): void {
    if (this.started) {
      this.writer.write({
        type: "text-end",
        id: this.messageId,
      });
    }
  }
}

/**
 * 将 LangGraph StreamEvent 转换为 AI SDK UIMessageStream
 */
export function convertLangGraphEventToUIStream(
  event: StreamEvent,
  textManager: TextStreamManager,
  writer: UIMessageStreamWriter,
): void {
  // 消息事件 - 使用 TextStreamManager 自动处理
  if (event.type === "message" && event.data.role === "assistant") {
    textManager.writeText(event.data.content);
  }
  // 其他事件 - 作为自定义 data 发送
  else {
    writer.write({
      type: "data-interview",
      data: event,
    });
  }
}
