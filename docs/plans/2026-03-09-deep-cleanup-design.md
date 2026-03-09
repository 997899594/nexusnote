# Deep Cleanup Architecture Design

> **For Claude:** This design intentionally chooses an aggressive, non-conservative path: correct target architecture first, then hard cutover without compatibility shims.

**Date:** 2026-03-09
**Scope:** Whole repository structural cleanup
**Decision Mode:** Architecture-first, destructive cleanup allowed

---

## 1. Goal

Build a single-path architecture across core product flows (interview/chat/learn/editor-related supporting layers), removing overdesign and parallel implementations.

Success means:
- One production path per capability
- No fallback/adapter/legacy compatibility layers
- No duplicate business intent across API/graph/repository/hook layers
- Lint errors cleared and warning debt significantly reduced after structural cutover

---

## 2. Non-Negotiable Principles

1. **Single-path by default**
   Every capability has exactly one authoritative runtime path.

2. **No compatibility scaffolding**
   No temporary wrappers, no dual-read/dual-write, no legacy parameter support kept “just in case”.

3. **YAGNI enforcement**
   Remove abstractions that don’t serve current runtime behavior.

4. **Boundary-only validation**
   Input validation is centralized at API/schema boundaries; internal layers avoid redundant defensive checks.

5. **Architecture correctness over short-term smoothness**
   Favor the structurally correct system, even if it requires broad edits.

---

## 3. Target Architecture Shape

### 3.1 Entry Layer (Routes/API)
- One route contract per business capability
- One event envelope format per streaming surface
- No parallel request parsing branches for legacy payload forms

### 3.2 Orchestration Layer (LangGraph/Agent Runtime)
- One orchestrator per capability (no side-by-side old/new orchestration)
- Unified state transition model and event emission semantics
- Remove alternate execution branches not used by the main chain

### 3.3 Data Layer (Repository/Schema Access)
- One repository path per intent (read/write/replace/upsert semantics clearly singular)
- Eliminate duplicated repository logic with overlapping responsibility
- Remove parallel persistence paths if they represent legacy mode

### 3.4 Frontend State Layer (Hooks/Store)
- One hook/store entry per page-level behavior
- Remove compatibility hooks and duplicate derived-state pipelines
- Keep minimal, explicit state flow from API contract to UI

### 3.5 Quality Layer (Lint/A11y/Unused)
- After structural cutover, perform repository-wide quality convergence
- Remove dead code and dead imports created by hard cleanup
- Resolve interaction semantics and a11y warnings without introducing new abstractions

---

## 4. Execution Order

1. **Entry hard cutover**
   Collapse API/route and event format to single contract.

2. **Orchestration hard cutover**
   Remove alternative graph/runtime branches; keep single orchestrator path.

3. **Data hard cutover**
   Consolidate repository operations to one intent-one path.

4. **Frontend state hard cutover**
   Delete duplicate hooks/state bridges; retain one UI state pipeline.

5. **Quality convergence pass**
   Clear lint errors and aggressively reduce warning debt caused by cleanup.

Each step is completed with verification gates before moving forward.

---

## 5. Verification Gates (Mandatory)

Per phase gate:
- `bun run typecheck`
- `bunx biome check . --max-diagnostics=200 --diagnostic-level=error`

End-state gate:
- typecheck passes
- lint errors = 0
- warning profile reduced and concentrated only in explicitly accepted remaining items

No “should pass” claims without fresh command output.

---

## 6. What Will Be Explicitly Removed

- Legacy/compat hooks where a canonical hook exists
- Duplicate API parameter branches supporting historical payload forms
- Alternative event payload shapes when one canonical shape is selected
- Repository variants implementing overlapping intent
- Orchestration branches not on the chosen runtime mainline
- Dead exports/utilities tied to removed paths

---

## 7. Out of Scope

- New feature delivery
- Product behavior expansion
- Future-proof abstraction layers
- Backward compatibility support for removed architectural paths

---

## 8. Acceptance Criteria

1. **Structural:** core domains no longer require path-choice decisions during maintenance.
2. **Operational:** commands for typecheck and lint-error pass cleanly.
3. **Maintainability:** same intent is edited in one place, not multiple parallel locations.
4. **Simplicity:** no extra adapters/fallbacks introduced during cleanup.

---

## 9. Next Step

Produce implementation plan with concrete, task-by-task destructive cleanup actions and file-level scope.
