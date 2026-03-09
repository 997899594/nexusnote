# Graph-First 课程生成架构设计（无版本管理）

## 背景与目标

本设计面向以下核心业务链路：
1. 多轮访谈收集用户画像（goal/background/outcome）
2. 生成最适合用户的课程大纲
3. 基于每个章节生成详细课程内容
4. 根据反馈继续优化内容

用户约束与偏好：
- 不追求快速上线，可接受重构
- 目标优先级：长期可演进
- **明确不需要大纲/课程的版本管理**
- 需要保留**最小审计日志**（触发时间、原因、结果、错误）

---

## 结论（推荐方案）

采用 **Graph-First Unified Runtime**：
- **LangGraph** 作为唯一流程编排层（状态、路由、持久化恢复）
- **AI SDK** 作为能力执行层（模型调用、工具适配、流式输出）
- 业务域独立为课程生成领域模型（画像/大纲/章节/反馈）

这不是二选一替换，而是职责清晰分层。

---

## 方案对比

### A. Graph-First Unified Runtime（推荐）
- 优点：流程一致、可观测、可恢复、扩展新流程成本低
- 代价：初始重构量较大

### B. Hybrid（Interview 用 Graph，其他保留 Agent）
- 优点：迁移风险中等
- 缺点：长期双栈认知与运维成本持续存在

### C. Agent-First + 手写状态机增强
- 优点：短期改动少
- 缺点：流程复杂后维护成本上升快，不利长期演进

---

## 目标架构

### 1) Interface Layer（API/前端边界）
- API 只做：鉴权、限流、输入校验、调用 graph、输出统一流式协议
- 前端只消费一种事件 envelope（避免 chat/interview 双协议）

### 2) Orchestration Layer（LangGraph）
拆分 4 类流程图：
1. IntakeGraph：访谈采集画像
2. PlanGraph：生成/更新当前大纲
3. AuthorGraph：按章节生成详细内容
4. ImproveGraph：基于反馈优化当前课程

统一要求：
- 明确 StateSchema
- Durable checkpoint（可跨请求恢复）
- 人工干预点（必要时可暂停/继续）

### 3) Capability Layer（AI SDK Adapters）
- Model Gateway（模型与参数统一出口）
- Tool Registry（课程相关工具统一注册）
- Stream Adapter（统一事件格式）

### 4) Domain Layer（课程业务真相）
- Interview Facts（当前画像）
- Course Plan（当前大纲）
- Chapter Lessons（当前章节内容）
- Feedback Signals（学习反馈与信号）

---

## 数据模型设计（无版本管理）

### A. 访谈事实层
- interview_sessions：访谈会话元信息
- interview_turns：逐轮消息与工具调用记录
- profile_facts_current：当前画像（goal/background/outcome + confidence + source_turn_id）

### B. 课程规划层
- course_plans_current：当前课程大纲主表（每 session 一条）
- course_plan_chapters_current：当前章节表（按 chapterOrder）

### C. 章节生成层
- chapter_lessons_current：每章当前内容
- chapter_generation_jobs：章节生成任务状态（queued/running/succeeded/failed）

### D. 最小审计日志
- generation_audit_logs：
  - sessionId
  - stage（intake/plan/author/improve）
  - triggerReason
  - startedAt/finishedAt
  - result（success/fail）
  - errorCode/errorMessage

> 说明：不保存旧内容版本，仅保存操作轨迹与结果。

---

## 关键约束（现代化实践）

1. 状态枚举化（避免自由 text 漂移）
   - interviewStatus / chapterStatus / stage
2. 幂等约束
   - 同一 stage + target 使用幂等键防重复覆盖
3. 章节唯一性
   - (courseSessionId, chapterOrder) 唯一
4. 原子写入
   - 覆盖当前态前先做 schema 校验；失败不落库
5. 观察性优先
   - 每个 graph 节点记录 traceId + latency + token + errorType

---

## 错误处理策略

1. 阶段级幂等：防重复触发造成脏覆盖
2. 章节级隔离：单章失败不影响其他章节
3. 失败可恢复：依赖 checkpoint 从阶段边界恢复
4. 覆盖保护：校验失败回退到上一个当前态
5. 审计可追责：每次重生成都可追踪触发原因与结果

---

## 验收标准（Definition of Done）

1. 访谈结束后，存在且仅存在一份当前大纲
2. 章节可并行生成，单章失败可单独重试
3. 重放同一阶段不会产生重复脏写（幂等成立）
4. 审计日志可回答“何时/为何/是否成功/为何失败”
5. 前端仅消费一种流式事件协议
6. 任一中断点可恢复执行，不需整链路重跑

---

## 分阶段落地建议

### Phase 1：统一边界
- 统一 API 输入输出契约
- 统一流式 envelope
- 固化状态枚举与幂等键

### Phase 2：编排收敛
- Intake + Plan 先迁移到 graph
- Author + Improve 后迁移

### Phase 3：清理旧路径
- 移除重复编排逻辑
- 保留 AI SDK 能力适配层

---

## 风险与对策

1. 双栈过渡期复杂度上升
   - 对策：先统一协议，再迁移编排
2. 覆盖式当前态误写
   - 对策：原子写入 + 幂等键 + 审计日志
3. 迁移期间行为不一致
   - 对策：阶段开关、灰度迁移、节点级观测

---

## 最终决策摘要

- 采用 Graph-First 架构
- 不做大纲/课程版本管理
- 保留最小审计日志
- 以长期可演进与可恢复执行为最高优先级
