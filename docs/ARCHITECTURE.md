# NexusNote 项目架构分析

> 最后更新：2026-03-10
> 版本：2.0.0

## 目录

1. [项目概览](#项目概览)
2. [技术栈](#技术栈)
3. [架构分层](#架构分层)
4. [核心模块](#核心模块)
5. [数据流](#数据流)
6. [目录结构](#目录结构)
7. [关键设计决策](#关键设计决策)

---

## 项目概览

**NexusNote** 是一个 AI 原生的知识管理应用，结合了：
- 流式 AI 对话和工具调用
- 基于 LangGraph 的访谈流程状态机
- 基于 Yjs + PartyKit 的实时协作编辑
- 基于 PostgreSQL + pgvector 的 RAG 向量检索

**核心能力**：
- 智能对话助手（多 Persona 支持）
- 结构化访谈生成课程大纲
- 实时协作编辑器
- 知识图谱和技能推荐
- 用户风格分析和个性化

---

## 技术栈

### 前端框架
- **Next.js 16** (App Router) - React 服务端组件 + 客户端组件
- **React 19** - UI 框架
- **TypeScript** - 类型安全
- **Tailwind CSS** - 样式系统
- **Framer Motion** - 动画

### AI 能力
- **AI SDK v6** (`@ai-sdk/react`, `@ai-sdk/openai`) - 流式对话
- **LangGraph** (`@langchain/langgraph`) - 状态机编排
- **LangChain** - AI 工具链
- **Gemini 3 Flash/Pro** - 默认 LLM（通过 302.ai）

### 数据层
- **PostgreSQL** - 主数据库
- **pgvector** - 向量存储（4000 维 Qwen3-Embedding-8B）
- **Drizzle ORM** - 类型安全的 ORM
- **Redis (ioredis)** - 缓存 + 队列
- **BullMQ** - 任务队列

### 实时协作
- **PartyKit** - WebSocket 服务器
- **Yjs** - CRDT 协同编辑
- **Tiptap 3.20** - 富文本编辑器

### 开发工具
- **Bun** - 包管理器 + 运行时
- **Biome** - Linter + Formatter
- **Zod** - 运行时类型验证

---

## 架构分层

```
┌─────────────────────────────────────────────────────────────┐
│                      Presentation Layer                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Next.js Pages│  │   Components │  │    Hooks     │      │
│  │  (App Router)│  │   (UI/Chat)  │  │ (useInterview)│     │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                      API Layer (Route Handlers)              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  /api/chat   │  │ /api/interview│ │ /api/courses │      │
│  │  (Streaming) │  │  (LangGraph)  │ │  (Generate)  │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                      Business Logic Layer                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  AI Agents   │  │  LangGraph   │  │  RAG Pipeline│      │
│  │  (lib/ai/)   │  │  (Interview) │  │  (lib/rag/)  │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                      Data Access Layer                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Drizzle ORM  │  │    Redis     │  │   PartyKit   │      │
│  │ (PostgreSQL) │  │   (Cache)    │  │  (Collab)    │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

---

## 核心模块

### 1. AI 对话系统 (`/api/chat`)

**架构模式**：AI SDK + Agent 选择器

```typescript
// 请求流程
User Input → Validation → Personalization Context → Agent Selection → Stream Response

// 关键文件
app/api/chat/route.ts              // 主路由，流式响应
lib/ai/agents/index.ts             // Agent 注册表
lib/ai/core/index.ts               // AI SDK 核心封装
lib/ai/personalization.ts          // Persona + 用户上下文
components/chat/useChatSession.ts  // 前端 Hook (AI SDK useChat)
```

**特点**：
- 使用 AI SDK 的 `streamText` 进行流式输出
- 支持多 Persona（默认、专业、创意等）
- 工具调用（RAG 检索、编辑器操作、技能推荐）
- 消息持久化到 PostgreSQL

---

### 2. 访谈系统 (`/api/interview`)

**架构模式**：LangGraph 状态机 + Transport/Reducer 分层

```typescript
// 请求流程
User Message → LangGraph StateGraph → SSE Events → Reducer → UI State

// 关键文件
app/api/interview/route.ts                    // SSE 流式路由
lib/ai/langgraph/interview/graph.ts           // LangGraph 状态图
lib/ai/runtime/interview/orchestrator.ts      // 模式编排器
hooks/interviewTransport.ts                   // Transport 层（网络）
hooks/interviewEventReducer.ts                // Reducer 层（状态机）
hooks/useInterview.ts                         // Hook 层（React 集成）
```

**状态机节点**：
1. `start` - 初始化
2. `ask_question` - 提问（传统/智能模式）
3. `process_answer` - 处理回答
4. `decide_next` - 决策下一步
5. `generate_outline` - 生成大纲
6. `end` - 结束

**事件类型**（Canonical Events）：
- `message` - 消息流
- `mode.switch` - 模式切换确认
- `state.patch` - 状态增量更新
- `state_update` - 完整状态更新
- `outline.preview` - 大纲预览
- `done` / `error` - 终态

**双模式**：
- **传统模式**：固定 3 个问题（目标、背景、期望）
- **智能模式**：基于 QVS（Question Value Score）动态选择问题

---

### 3. 实时协作编辑器

**架构模式**：Yjs CRDT + PartyKit WebSocket

```typescript
// 协作流程
Client A → Yjs Doc → PartyKit Server → Yjs Doc → Client B

// 关键文件
party/server.ts                    // PartyKit 服务器入口
components/editor/EditorClient.tsx // Tiptap 编辑器组件
lib/tiptap/extensions.ts           // Tiptap 扩展配置
```

**特点**：
- 使用 `y-partykit` 进行 Yjs 同步
- 支持多用户光标显示
- 快照持久化到 PostgreSQL
- Markdown 双向转换

---

### 4. RAG 检索系统

**架构模式**：Embedding → Vector Search → Rerank → Context

```typescript
// 检索流程
Query → Embedding (Qwen3-8B) → pgvector Search → Rerank (Optional) → Top-K Results

// 关键文件
lib/rag/index.ts                   // RAG 主入口
lib/rag/utils/embedding.ts         // Embedding 生成
lib/ai/tools/rag/retrieve.ts       // RAG 工具（供 Agent 调用）
```

**配置**：
- Embedding 模型：`Qwen/Qwen3-Embedding-8B` (4000 维)
- Reranker 模型：`Qwen/Qwen3-Reranker-8B` (可选)
- 相似度阈值：0.3
- Top-K：5

---

### 5. 用户个性化系统

**架构模式**：风格分析 + Persona 适配

```typescript
// 个性化流程
User Messages → Style Analysis → Profile Update → Persona Adaptation

// 关键文件
lib/style/analyzer.ts              // 风格分析器
lib/ai/personas/index.ts           // Persona 定义
app/api/style/analyze/route.ts     // 分析 API
stores/userPreferences.ts          // 用户偏好 Store
```

**分析维度**：
- **语言复杂度**：词汇、句子、抽象层次
- **沟通风格**：直接性、简洁性、正式度、情感强度
- **大五人格**：开放性、尽责性、外向性、宜人性、神经质

**Persona 类型**：
- `default` - 平衡型
- `professional` - 专业型
- `creative` - 创意型
- `concise` - 简洁型

---

## 数据流

### 1. 对话流（Chat）

```
┌─────────┐
│  User   │
└────┬────┘
     │ 1. Send Message
     ↓
┌─────────────────┐
│ useChatSession  │ (AI SDK useChat)
└────┬────────────┘
     │ 2. POST /api/chat
     ↓
┌─────────────────┐
│ /api/chat       │
│ - Validate      │
│ - Personalize   │
│ - Select Agent  │
└────┬────────────┘
     │ 3. streamText()
     ↓
┌─────────────────┐
│ AI Agent        │
│ - Tool Calls    │
│ - RAG Retrieve  │
└────┬────────────┘
     │ 4. SSE Stream
     ↓
┌─────────────────┐
│ useChatSession  │
│ - Append Msg    │
│ - onFinish      │
└────┬────────────┘
     │ 5. Persist
     ↓
┌─────────────────┐
│  PostgreSQL     │
└─────────────────┘
```

### 2. 访谈流（Interview）

```
┌─────────┐
│  User   │
└────┬────┘
     │ 1. Send Message
     ↓
┌─────────────────┐
│ useInterview    │
└────┬────────────┘
     │ 2. Transport.send()
     ↓
┌─────────────────┐
│ POST /interview │
└────┬────────────┘
     │ 3. LangGraph.stream()
     ↓
┌─────────────────┐
│ StateGraph      │
│ - ask_question  │
│ - process_answer│
│ - decide_next   │
└────┬────────────┘
     │ 4. SSE Events
     ↓
┌─────────────────┐
│ Transport       │
│ - Parse SSE     │
│ - Deduplicate   │
└────┬────────────┘
     │ 5. Events
     ↓
┌─────────────────┐
│ Reducer         │
│ - State Machine │
└────┬────────────┘
     │ 6. Domain State
     ↓
┌─────────────────┐
│ useInterview    │
│ - UI State      │
│ - Messages      │
└─────────────────┘
```

### 3. 协作编辑流（Collaboration）

```
┌─────────┐
│ Client A│
└────┬────┘
     │ 1. Edit Document
     ↓
┌─────────────────┐
│ Yjs Doc (Local) │
└────┬────────────┘
     │ 2. Y.Update
     ↓
┌─────────────────┐
│ PartyKit Server │
│ - Broadcast     │
└────┬────────────┘
     │ 3. Y.Update
     ↓
┌─────────────────┐
│ Yjs Doc (Remote)│
└────┬────────────┘
     │ 4. Apply Update
     ↓
┌─────────┐
│ Client B│
└─────────┘
```

---

## 目录结构

```
nexusnote/
├── app/                          # Next.js App Router
│   ├── api/                      # API 路由
│   │   ├── chat/                 # 对话 API
│   │   ├── interview/            # 访谈 API
│   │   ├── courses/              # 课程生成 API
│   │   ├── style/                # 风格分析 API
│   │   └── ...
│   ├── chat/                     # 对话页面
│   ├── interview/                # 访谈页面
│   ├── editor/                   # 编辑器页面
│   └── layout.tsx                # 根布局
│
├── components/                   # React 组件
│   ├── chat/                     # 对话组件
│   │   ├── ChatInterface.tsx
│   │   └── useChatSession.ts    # AI SDK useChat 封装
│   ├── interview/                # 访谈组件
│   ├── editor/                   # 编辑器组件
│   └── ui/                       # 通用 UI 组件
│
├── hooks/                        # 自定义 Hooks
│   ├── useInterview.ts           # 访谈 Hook（重构后）
│   ├── interviewTransport.ts    # Transport 层
│   ├── interviewEventReducer.ts # Reducer 层
│   └── streamEnvelope.ts         # SSE 解析
│
├── lib/                          # 业务逻辑库
│   ├── ai/                       # AI 相关
│   │   ├── agents/               # Agent 定义
│   │   ├── core/                 # AI SDK 核心封装
│   │   ├── langgraph/            # LangGraph 状态机
│   │   │   ├── interview/        # 访谈状态图
│   │   │   └── course/           # 课程生成状态图
│   │   ├── runtime/              # 运行时
│   │   │   ├── contracts.ts      # 事件协议定义
│   │   │   └── interview/        # 访谈编排器
│   │   ├── personas/             # Persona 定义
│   │   ├── tools/                # AI 工具
│   │   │   ├── rag/              # RAG 检索工具
│   │   │   ├── editor/           # 编辑器工具
│   │   │   └── ...
│   │   └── prompts/              # Prompt 模板
│   ├── rag/                      # RAG 检索
│   │   ├── index.ts              # 主入口
│   │   └── utils/                # Embedding 等工具
│   ├── chat/                     # 对话逻辑
│   ├── course/                   # 课程逻辑
│   ├── style/                    # 风格分析
│   └── tiptap/                   # Tiptap 配置
│
├── stores/                       # Zustand 状态管理
│   ├── interview.ts              # 访谈状态
│   ├── userPreferences.ts        # 用户偏好
│   └── chatSession.ts            # 对话会话状态
│
├── db/                           # 数据库
│   ├── schema.ts                 # Drizzle Schema
│   └── index.ts                  # DB 实例
│
├── party/                        # PartyKit 服务器
│   └── server.ts                 # WebSocket 服务器
│
├── config/                       # 配置
│   └── env.ts                    # 环境变量（Zod 验证）
│
├── docs/                         # 文档
│   ├── plans/                    # 实现计划
│   └── ARCHITECTURE.md           # 本文档
│
└── tests/                        # 测试
```

---

## 关键设计决策

### 1. 为什么选择 Next.js App Router？

**决策**：使用 Next.js 16 App Router 而非 Pages Router

**理由**：
- **服务端组件优先**：减少客户端 JS 体积，提升首屏性能
- **流式渲染**：支持 Suspense 和流式 SSR
- **并行路由**：支持复杂布局（如对话 + 侧边栏）
- **Server Actions**：简化表单提交和数据变更

**权衡**：
- 学习曲线较陡
- 生态工具适配中（部分库仅支持 Pages Router）

---

### 2. 为什么 Interview 使用 LangGraph 而 Chat 使用 AI SDK？

**决策**：
- **Chat**：AI SDK `streamText` + Agent 选择器
- **Interview**：LangGraph StateGraph + SSE 事件流

**理由**：
- **Chat 场景**：
  - 单轮对话为主
  - 工具调用简单（RAG、编辑器操作）
  - AI SDK 提供开箱即用的流式支持

- **Interview 场景**：
  - 多轮对话，状态复杂（模式切换、问题选择、大纲生成）
  - 需要状态持久化和恢复（LangGraph Checkpoint）
  - 需要条件分支和循环（智能模式的 QVS 决策）

**权衡**：
- LangGraph 更重，但提供了状态机的确定性和可测试性
- AI SDK 更轻，但不适合复杂状态编排

---

### 3. 为什么 Interview 前端重构为 Transport + Reducer？

**决策**：将 `useInterview` 拆分为三层：
1. **Transport 层**：网络 + SSE 解析
2. **Reducer 层**：纯函数状态机
3. **Hook 层**：React 集成

**理由**：
- **职责分离**：网络、领域逻辑、UI 状态各司其职
- **可测试性**：Reducer 是纯函数，易于单元测试
- **可维护性**：修改网络层不影响状态机，反之亦然
- **可复用性**：Reducer 可在非 React 环境复用

**权衡**：
- 代码量增加（3 个文件 vs 1 个文件）
- 但长期维护成本降低

---

### 4. 为什么使用 Drizzle ORM 而非 Prisma？

**决策**：使用 Drizzle ORM

**理由**：
- **类型安全**：完全类型推导，无需生成步骤
- **性能**：零运行时开销，直接生成 SQL
- **灵活性**：支持原生 SQL 和复杂查询
- **pgvector 支持**：通过 `customType` 轻松集成向量类型

**权衡**：
- 生态较小（相比 Prisma）
- 缺少 Prisma Studio 等可视化工具（但有 Drizzle Studio）

---

### 5. 为什么使用 Bun 而非 npm/pnpm？

**决策**：使用 Bun 作为包管理器和运行时

**理由**：
- **速度**：安装速度比 npm 快 10-20 倍
- **内置测试**：`bun test` 无需额外配置
- **兼容性**：完全兼容 npm 生态
- **TypeScript 原生支持**：无需 ts-node

**权衡**：
- 生态成熟度不如 npm
- 部分边缘场景可能有兼容性问题

---

### 6. 为什么使用 Zustand 而非 Redux？

**决策**：使用 Zustand 进行客户端状态管理

**理由**：
- **简洁**：无需 actions/reducers/dispatch 样板代码
- **性能**：基于 React Context，但避免了不必要的重渲染
- **TypeScript 友好**：类型推导自然
- **体积小**：~1KB gzipped

**权衡**：
- 缺少 Redux DevTools 的时间旅行调试
- 但 Zustand 有自己的 DevTools 扩展

---

### 7. 为什么使用 PartyKit 而非自建 WebSocket？

**决策**：使用 PartyKit 作为协作后端

**理由**：
- **开箱即用**：内置房间管理、连接池、持久化
- **Yjs 集成**：`y-partykit` 提供无缝集成
- **边缘部署**：支持 Cloudflare Workers
- **开发体验**：本地开发简单（`bunx partykit dev`）

**权衡**：
- 依赖第三方服务（但可自托管）
- 定价模型需评估（免费层足够开发使用）

---

## 性能优化策略

### 1. 前端优化
- **代码分割**：Next.js 自动按路由分割
- **图片优化**：使用 `next/image` 自动优化
- **字体优化**：使用 `next/font` 自托管字体
- **流式渲染**：Suspense + 服务端组件

### 2. API 优化
- **流式响应**：Chat 和 Interview 均使用 SSE 流式输出
- **并发控制**：BullMQ 限制 RAG 任务并发数
- **缓存策略**：Redis 缓存 Embedding 结果

### 3. 数据库优化
- **索引**：为常用查询字段添加索引
- **向量索引**：pgvector 使用 HNSW 索引
- **连接池**：Drizzle 配置连接池

---

## 安全考虑

### 1. 认证授权
- **NextAuth.js**：统一认证层
- **JWT**：无状态会话管理
- **RBAC**：基于角色的访问控制（待实现）

### 2. 数据安全
- **SQL 注入防护**：Drizzle ORM 参数化查询
- **XSS 防护**：React 自动转义
- **CSRF 防护**：NextAuth.js 内置

### 3. API 安全
- **速率限制**：Redis 实现（待完善）
- **输入验证**：Zod Schema 验证
- **错误处理**：统一错误响应格式

---

## 部署架构

### 开发环境
```
Local Machine
├── Next.js Dev Server (localhost:3000)
├── PartyKit Dev Server (localhost:1234)
├── PostgreSQL (localhost:5433)
└── Redis (localhost:6380)
```

### 生产环境（推荐）
```
Vercel (Next.js)
├── Edge Functions (API Routes)
└── Static Assets (CDN)

PartyKit Cloud (Collaboration)

Supabase / Neon (PostgreSQL + pgvector)

Upstash (Redis)
```

---

## 未来规划

### 短期（1-3 个月）
- [ ] 完善 Interview 智能模式的 QVS 算法
- [ ] 添加课程学习进度追踪
- [ ] 实现知识图谱可视化
- [ ] 优化 RAG 检索质量

### 中期（3-6 个月）
- [ ] 多租户支持（团队协作）
- [ ] 移动端适配（PWA）
- [ ] 离线模式支持
- [ ] 插件系统（自定义 Agent）

### 长期（6-12 个月）
- [ ] 本地 LLM 支持（Ollama 集成）
- [ ] 多模态支持（图片、音频）
- [ ] 联邦学习（隐私保护的风格分析）
- [ ] 开放 API（第三方集成）

---

## 参考资料

### 官方文档
- [Next.js App Router](https://nextjs.org/docs/app)
- [AI SDK](https://sdk.vercel.ai/docs)
- [LangGraph](https://langchain-ai.github.io/langgraph/)
- [Drizzle ORM](https://orm.drizzle.team/)
- [PartyKit](https://docs.partykit.io/)

### 内部文档
- [CLAUDE.md](../CLAUDE.md) - 项目指南
- [DEPLOYMENT.md](../DEPLOYMENT.md) - 部署指南
- [docs/plans/](./plans/) - 实现计划

---

**维护者**：NexusNote Team
**最后更新**：2026-03-10
**版本**：2.0.0
