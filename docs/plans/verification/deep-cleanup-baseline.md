# Deep Cleanup Verification Baseline

Date: 2026-03-09
Plan: `docs/plans/2026-03-09-deep-cleanup-implementation-plan.md`

## Verification Commands

- `bun run typecheck`
- `bunx biome check . --max-diagnostics=200 --diagnostic-level=error`
- `bun run lint`

## Baseline Run Results

### 1) Typecheck

Command: `bun run typecheck`

Result:
- Exit code: 0
- Output:
  - `$ tsc --noEmit`

### 2) Biome Error Gate

Command: `bunx biome check . --max-diagnostics=200 --diagnostic-level=error`

Result:
- Exit code: 0
- Output summary:
  - `Checked 239 files in 63ms. No fixes applied.`

### 3) Full Lint

Command: `bun run lint`

Result:
- Exit code: 1
- Output summary:
  - `Checked 239 files in 46ms. No fixes applied.`
  - `Found 35 warnings.`

Top warning categories observed:
- a11y: button type, static element interactions, SVG title
- correctness: unused params/imports/variables, exhaustive deps
- suspicious: array index keys
- security: `dangerouslySetInnerHTML` warning in markdown renderer

## Baseline Conclusion

- Typecheck baseline is clean.
- Biome error gate baseline is clean (0 errors).
- Full lint has warning debt to converge in later cleanup tasks.
