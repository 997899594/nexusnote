# Graph-First Verification Checklist

- [x] `bun run typecheck`
- [ ] `bun run lint` (currently fails due to pre-existing repository-wide lint issues not introduced by Task 6/7/8 work)
- [x] `bun test /Users/findbiao/projects/nexusnote/lib/ai/runtime/contracts.test.ts`
- [x] `bun test /Users/findbiao/projects/nexusnote/lib/ai/langgraph/interview/graph.test.ts`
- [x] `bun test /Users/findbiao/projects/nexusnote/lib/ai/langgraph/course/author/graph.test.ts`
- [x] `bun test /Users/findbiao/projects/nexusnote/hooks/streamEnvelope.test.ts`

## Notes

- Lint failures are mostly in unrelated files (for example `app/interview/page.tsx`, `components/chat/PersonaSelector.tsx`, `app/learn/[id]/components/LearnEditor.tsx`) and existed outside this task scope.
- Task-local code is type-safe and target tests are passing.
