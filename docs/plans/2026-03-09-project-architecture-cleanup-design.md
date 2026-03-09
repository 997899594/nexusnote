# 2026-03-09 项目架构整理与清理设计（结构优先）

## 1. 背景与目标

本轮目标为：**全面治理 + 全仓可改（允许小幅行为修正）+ 结构优先**。

核心意图：
- 明确模块边界与依赖方向
- 统一运行时与领域入口
- 清理重复实现与历史残留
- 在不引入过度工程的前提下提升可维护性

非目标：
- 不追求一次性完善所有测试基础设施
- 不进行与结构治理无关的大规模功能扩展

---

## 2. 目标架构与边界

### 2.1 分层与职责

依赖方向保持单向：

`app/*` → `lib/ai/runtime/*` → `lib/course/*` → `db/*`

并行消费层：`hooks/*`、`components/*`。

- `app/*`：路由与协议适配层（HTTP/SSE、鉴权、参数校验）
- `lib/ai/runtime/*`：AI 运行时编排（会话状态、事件流、graph 调度）
- `lib/course/*`：课程领域规则与用例（current-course 业务决策）
- `db/*`：数据访问（schema/repo/query），不承载业务规则
- `hooks/*`：前端状态消费与聚合，不定义后端业务分支
- `components/*`：UI 展示与交互组合

### 2.2 当前改动落位原则

- `db/current-course-repo.ts`：定位为持久化边界
- `lib/course/*`：承接 current-course 领域规则
- `lib/ai/runtime/*` 与 `lib/ai/langgraph/*`：形成“编排 + graph”清晰关系
- `hooks/useLangGraphChat.ts`、`hooks/streamEnvelope.ts`：只负责协议消费与状态映射

### 2.3 必须满足的结构约束

- route 不直接写 SQL / 不内联复杂领域规则
- hooks 不实现后端业务决策
- runtime 不依赖 React/UI
- 同一业务规则只存在一个权威位置

---

## 3. 目录整理动作清单

### 3.1 归并与入口统一

1. interview 路径：
   - `app/api/interview/route.ts` 保持协议层最小职责
   - 编排逻辑统一沉淀到 `lib/ai/runtime/interview/*`（或单一等价入口）

2. current-course 路径：
   - `db/current-course-repo.ts` 仅暴露 repo 能力
   - `lib/course/*` 暴露领域用例，不让 route 直连 repo 细节

### 3.2 重复实现清理

1. `hooks/useInterview.ts` 与 `hooks/useLangGraphChat.ts`：
   - 保留一个主 hook
   - 另一个转薄适配层或删除

2. `hooks/streamEnvelope.ts` 与后端 SSE：
   - 固化统一 envelope 协议
   - 消除多处分叉解析

### 3.3 校验边界收敛

- `lib/ai/validation.ts`：保留跨层通用校验
- route 专有校验下沉到 route 邻近目录

### 3.4 删除标准

- 无引用的旧 helper / 重复 parser 直接删除
- 同义命名统一后删除别名层
- 历史文档保留，新增本轮独立设计与实施文档

---

## 4. 数据流设计

### 4.1 后端

`app/api/interview/route.ts` → `runtime orchestrator` → `course usecase` → `db repo` → `runtime` 组装 SSE 事件 → `route` 输出

约束：
- SSE 事件结构由 runtime 单点定义
- current-course 业务决策仅在领域层
- db 仅返回数据事实

### 4.2 前端

`useLangGraphChat/useInterview（收敛后主 hook）` → `streamEnvelope` 解析 → React state → `components/*`

约束：
- hook 不反推后端业务逻辑
- UI 只消费展示态与事件态

---

## 5. 错误处理策略

- route：鉴权/参数/不可恢复错误映射为统一 HTTP 或 SSE 错误
- runtime：模型与 graph 异常统一包装（错误码 + 可读信息）
- domain：使用可辨识业务错误类型（如 course not found）
- db：仅抛数据访问语义错误

原则：错误语义在最懂业务的层定义，上层只做映射。

---

## 6. 验证策略与完成门槛

### 6.1 静态验证（强制）

- `bun run typecheck`
- `bun run lint`（若当前可运行）

### 6.2 关键路径验证（结构优先）

- interview SSE 事件字段一致性
- envelope 解析一致性（事件不丢失/不误判）
- current-course repo/domain 调用链可验证

### 6.3 完成门槛

- 无悬空 import
- 不新增循环依赖
- 关键入口职责边界清晰
- 重复实现有可追踪删除依据

---

## 7. 实施顺序（高层）

1. 先做目录归并与统一导出（不改行为）
2. 再做调用替换与边界收敛（最小行为修正）
3. 最后删除旧实现并执行验证

通过“移动/替换/删除”三步拆分，降低重构风险并保持可回滚性。
