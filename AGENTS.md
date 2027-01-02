# ibbun — agent instructions

Many agents build ibbun in parallel. The supervisor does not review code; CI gates and a separate verifier agent do. Read these before changing anything:

- [`CONTEXT.md`](CONTEXT.md): the domain glossary. Use its terms in code, issues and PRs.
- [`docs/architecture.md`](docs/architecture.md): slices, core modules and the dependency rules CI enforces.
- [`docs/adr/`](docs/adr/): why things are the way they are.
- [`docs/build-plan.md`](docs/build-plan.md): the implementation issues, their order and blockers. Pick only issues labelled `ready-for-agent`.
- [`docs/licensing.md`](docs/licensing.md): which licences content may have, and how Attribution is computed and shown. Read it before importing, generating or displaying content.

## Rules

- Work in **ub-mode** (`.agents/skills/ub-mode`) for every code change. Its tools `crapper`, `dryer` and `mutator` come from `github.com/unclebob/*` and must be cloned side by side.
- One issue → one slice folder. **Never import another slice.** Reach shared state only through core interfaces.
- You may make **additive** changes to a core module in your slice PR. **Breaking** core changes and new core modules need their own issue.
- The interface is in English and Japanese. Write screen text as `t("English")` and add its Japanese to your slice's `words.ts`; give a nav entry its `ja`. Meanings and explanations of Japanese stay in English. `scripts/gates/japanese.test.ts` fails on text written straight into a screen.
- Prefer copying small logic over coupling packages. Domain rules always go in core.
- Run `crapper`, `dryer` and `mutator` locally before pushing, so CI (slow) only confirms them. They are cloned next to the repo (`scripts/gates/setup-tools.ts` clones them; set `UB_TOOLS` to their folder, e.g. when you work in a worktree). From the repo root: (1) coverage for each changed package, `node node_modules/vitest/vitest.mjs run --root <package> --coverage --coverage.reporter=lcovonly --coverage.reportsDirectory=$PWD/target/coverage/typescript/<group>__<package>`, then `rootedLcov` from `scripts/gates/gates.ts` on its `lcov.info` (or `pnpm test:packages --coverage` for everything); (2) `git reset --soft $(git merge-base origin/main HEAD)` so `--changed` sees the PR's files, and restore HEAD afterwards; (3) `sh $UB_TOOLS/crapper/crapper --changed --use-existing-coverage --threshold 9.99`, `pnpm gate:dryer` and `pnpm gate:mutator --changed --use-existing-coverage`. Fix what they report before you push; say in the PR what you ran. On Windows, `mutator` builds its workers with symlinks and fails with `WinError 1314` unless Developer Mode is on (Settings, For developers); `crapper` and `dryer` run without it. `pnpm gate:mutator --changed` also finds no files on Windows, because its `/<file>` filter does not resolve; pass `--test-command "node node_modules/vitest/vitest.mjs run --passWithNoTests <package>/"` to `mutator` directly instead. Without a working `mutator`, say so in the PR and let CI run it.
- Before opening a PR, update your slice's file in `.agents/skills/verify-ibbun/features/` (`/maintain-verification-skill`, pstack). A different agent verifies the PR.
- Push a branch and open a PR. Never push to the main line.
- After your PR merges, close the issue it resolves (`gh issue close <n> -c "Done in #<pr>."`), then check with `gh issue view <n>` that it is closed. Auto-merge and a "Closes #n" line have left issues open before.

## Strict input and minimal comments

Full rules, reference pattern and alternatives: [ADR 0025](docs/adr/0025-strict-input-and-minimal-comments.md).

1. Parse every value crossing a boundary once, at that boundary, with a strict schema (`z.strictObject`). Never `.passthrough()`, `.loose()`, `.strip()`, `.catch()` or a silent `.default()` on request data.
2. Invalid input is an error, never absence: no `safeParse(x).data`, no `?? fallback` or `|| ""` on input, no silent `trim()` or `toUpperCase()`. A failed parse returns 400.
3. Reject unknown keys, empty or whitespace-only strings, duplicate query keys, wrong content type (415) and oversized bodies (413).
4. Bound every string, array and number. Use the branded ids from `@ibbun/shared`, including path params.
5. No `as`, `!` or `as unknown as` on external data. Types come from `z.infer`.
6. Errors are `{ message }`: 400 for a bad shape, 404 for a well-formed id that does not exist.
7. Comments are rare: a one-line `// why:` for an invariant, external quirk, unit or safety warning, plus licence headers and reasoned tool directives. Never restating JSDoc, links, dividers, dead code, TODO/FIXME, history or design names. No comments in tests. At most 5 per file. CSS and shell follow the same rules.
