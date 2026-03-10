# 2026-03-09 高价值访谈双路径设计（Traditional + Intelligent）

## 1. 目标与原则

本设计目标是：在保留传统访谈路径作为稳定基线的前提下，新增智能访谈路径，并确保智能路径只问对课程大纲有决策价值的问题。

核心原则：
- 双路径并存，长期可对比（不互相覆盖）
- 不废话 = 高信息增益，不是短字数
- 每轮最多一个问题，且必须能改变大纲决策
- 智能模式不自动降级到传统模式
- 中途切换下一轮生效，保留已采集画像
- 前端统一使用 AI SDK 管理消息流，后端按场景选择 Graph/非 Graph

---

## 2. 总体架构

### 2.1 双路径架构

- Traditional Path（基线）：固定骨架采集（goal/background/outcome）
- Intelligent Path（实验）：价值驱动提问（只问高 QVS 问题）

统一入口：`/api/interview`
- 同一 API，按 `mode` 分流到不同策略图
- 同一协议，便于前端统一渲染和 A/B 对比

### 2.2 智能路径核心节点

智能模式采用策略驱动图：
1. Evidence Aggregator：聚合用户输入、历史会话、RAG 证据
2. Uncertainty Scorer：计算候选未知点价值
3. Question Policy：选出本轮唯一问题
4. Critic Gate：拦截低价值/重复问题
5. Generator：生成用户可答、可执行的问题表达
6. Outline Planner：满足收敛条件后生成大纲

---

## 3. “高价值问题”定义与决策规则

### 3.1 高价值判定

问题必须至少满足以下之一：
1. 会改变大纲结构（章节、顺序、深度、项目类型）
2. 会改变学习路径（理论优先 vs 项目优先等）
3. 会改变可执行约束（时间、先修、工具限制）
4. 会显著降低失败风险（难度错配、不可落地）

### 3.2 Question Value Score（QVS）

每个候选问题计算：

`QVS = (Impact × Uncertainty × Actionability) - UserCost - RedundancyPenalty`

- Impact：对大纲决策影响程度
- Uncertainty：当前不确定性
- Actionability：答案可直接转成大纲动作程度
- UserCost：回答负担
- RedundancyPenalty：与历史问题重复度惩罚

策略：
- 每轮仅提 Top-1 问题
- 若 `QVS < askThreshold`，本轮不提问，进入收敛判断

### 3.3 三重拒问门（Anti-Noise Gates）

候选问题任一失败即拒绝：
1. 不改大纲就拒绝
2. 可从现有证据推断就拒绝
3. 与近期问题语义重复就拒绝

---

## 4. 状态模型与持久化

### 4.1 共享会话层

- sessionId
- mode（traditional/intelligent）
- modeEffectiveFromTurn（切换下一轮生效）
- turnIndex
- status（collecting/ready/completed）
- outlineVersion

### 4.2 Traditional 状态（保留）

- profile.goal
- profile.background
- profile.outcome

### 4.3 Intelligent 状态（新增）

- signals: `Record<string, SignalState>`
  - value
  - confidence
  - evidence[]
  - lastUpdatedTurn
- unknowns[]
- questionCandidates[]
- decisionLog[]
- stopScore

### 4.4 轻量对比日志（人工评估友好）

每轮记录：
- mode
- askedQuestion
- qvs
- decisionAtStake
- outlineDeltaHint
- finalApplied

---

## 5. 前后端分层与数据流

### 5.1 分层职责

- 前端：AI SDK 管理消息流与会话状态
- 协议层：统一 message + data parts 协议
- 编排层：Graph/非 Graph 按场景选择
- 领域层：traditional/intelligent 策略隔离

### 5.2 请求契约

`POST /api/interview`
- message
- threadId?
- courseId?
- mode?
- modeSwitchRequested?
- idempotencyKey?

### 5.3 流式协议（AI SDK 友好）

数据 part 类型：
- session.meta
- state.patch
- decision.log
- question.selected
- outline.preview
- mode.switch
- warning

约束：
- `state.patch` 只传增量
- `mode.switch` 只在下一轮起点生效
- assistant 文本与结构化状态分离

---

## 6. 停止条件与错误边界

### 6.1 停止条件（置信度优先）

1. 主条件：关键决策信号置信度达到阈值
2. 次条件：连续 N 轮低信息增益
3. 保护条件：达到最大轮次/时长

### 6.2 智能模式回退（非降级）

不自动切回传统，允许以下出口：
- Exit A：生成带置信标注的大纲草案
- Exit B：请求一个最小补充问题
- Exit C：安全终止（证据不足说明）

### 6.3 防死循环硬限制

- maxTurnsInIntelligent
- maxConsecutiveLowGain
- maxConsecutiveCriticReject
- maxRetriesPerErrorType

---

## 7. 对比评估方案（手测优先）

### 7.1 场景集

每组都跑 traditional + intelligent：
1. 目标清晰、背景模糊
2. 目标模糊、约束明确
3. 信息冲突

### 7.2 对比维度

1. 高价值命中率
2. 无效问题数
3. 收敛效率（轮次）
4. 大纲可执行性
5. 主观体感评分

### 7.3 通过门槛

智能路径应满足：
- 无效问题显著少于传统
- 同轮次下可执行性不低于传统
- 主观评分稳定高于传统

---

## 8. 迁移策略（现代化，不是最小改动）

1. 先统一前端到 AI SDK 消息管理
2. 协议升级为 message + data parts
3. 后端保持引擎多态（Graph 仅用于策略推理场景）
4. 智能路径落地 QVS + Critic Gate + stopScore
5. 双路径并行运行，人工评估后决定默认策略

---

## 9. 结论

本方案不是简单补丁，而是将访谈系统升级为“价值驱动决策系统”：
- 传统路径保留，确保稳定与可对照
- 智能路径聚焦信息增益，避免无关问题
- 前端体验统一到 AI SDK，后端保持可插拔编排

该设计可在不引入重型指标系统的情况下，快速形成可验证的智能升级闭环。
