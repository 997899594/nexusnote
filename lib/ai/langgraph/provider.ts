/**
 * LangChain Provider - LangChain 模型单例
 *
 * 为 LangGraph 提供 LangChain 兼容的模型实例
 * 复用与 aiProvider 相同的 API 配置
 */

import { ChatOpenAI } from "@langchain/openai";

// ============================================
// Model Configuration
// ============================================

const MODELS = {
  chat: "gemini-2.0-flash-exp",
  pro: "gemini-2.0-pro-exp",
} as const;

type ModelType = keyof typeof MODELS;

// ============================================
// LangChain Provider Singleton
// ============================================

class LangChainProvider {
  private static instance: LangChainProvider;
  private chatModel: ChatOpenAI | null = null;
  private proModel: ChatOpenAI | null = null;
  private apiKey: string | null = null;
  private baseURL = "https://api.302.ai/v1";

  private constructor() {
    this.initialize();
  }

  static getInstance(): LangChainProvider {
    if (!LangChainProvider.instance) {
      LangChainProvider.instance = new LangChainProvider();
    }
    return LangChainProvider.instance;
  }

  private initialize(): void {
    this.apiKey = process.env.AI_302_API_KEY ?? null;
    if (!this.apiKey) {
      console.warn("[LangChain] AI_302_API_KEY not set, provider not initialized");
      return;
    }
    console.log("[LangChain] Initialized: 302.ai");
  }

  isConfigured(): boolean {
    return this.apiKey !== null;
  }

  /** 获取 Chat 模型（延迟初始化，单例） */
  getChatModel(temperature = 0.7): ChatOpenAI {
    if (!this.chatModel) {
      if (!this.apiKey) {
        throw new Error("LangChain Provider not initialized. Set AI_302_API_KEY.");
      }
      this.chatModel = new ChatOpenAI({
        model: MODELS.chat,
        temperature,
        configuration: {
          baseURL: this.baseURL,
          apiKey: this.apiKey,
        },
      });
    }
    return this.chatModel;
  }

  /** 获取 Pro 模型（延迟初始化，单例） */
  getProModel(temperature = 0.7): ChatOpenAI {
    if (!this.proModel) {
      if (!this.apiKey) {
        throw new Error("LangChain Provider not initialized. Set AI_302_API_KEY.");
      }
      this.proModel = new ChatOpenAI({
        model: MODELS.pro,
        temperature,
        configuration: {
          baseURL: this.baseURL,
          apiKey: this.apiKey,
        },
      });
    }
    return this.proModel;
  }

  /** 获取带自定义温度的新模型实例 */
  createModel(type: ModelType = "chat", temperature = 0.7): ChatOpenAI {
    if (!this.apiKey) {
      throw new Error("LangChain Provider not initialized. Set AI_302_API_KEY.");
    }
    return new ChatOpenAI({
      model: MODELS[type],
      temperature,
      configuration: {
        baseURL: this.baseURL,
        apiKey: this.apiKey,
      },
    });
  }
}

export const langchainProvider = LangChainProvider.getInstance();
