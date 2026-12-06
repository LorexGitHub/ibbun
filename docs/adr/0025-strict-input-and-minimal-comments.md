# ADR 0025: Strict input and minimal comments

- Status: Accepted
- Date: 2026-12-06

## Context

The code is the only source of truth. Two habits erode that: input that is quietly repaired or defaulted instead of rejected, and comments that restate, point at, or outlive the code. Many agents write ibbun in parallel, so the rules need to be short, checkable and enforced by CI instead of by review.

## Decision

### Strict input

1. Every value that crosses a process or trust boundary is parsed once, at that boundary, by a strict schema. Boundaries: HTTP query, params, headers and body; job payloads; environment and config; files and dataset rows; LLM output; anything the web app reads from the URL or storage.
2. Objects are `z.strictObject`. Never `.passthrough()`, `.loose()`, `.strip()`, `.catch()`, or a silent `.default()` on request data.
3. Invalid input is an error, never absence. No `safeParse(x).data` on input, no `?? fallback` or `|| ""` that turns bad input into a valid-looking value, no `toUpperCase()` or `trim()` that quietly repairs it. A failed parse returns 400.
4. Rejected with an error, not ignored: unknown keys, empty or whitespace-only strings, duplicate query keys, wrong content type (415), oversized body (413).
5. Every string, array and number has a bound. Ids use the branded schemas from `@ibbun/shared`, including path params.
6. No `as`, `!` or `as unknown as` on external data. After the parse, types come from the schema (`z.infer`).
7. One error shape: `{ message }`. 400 for a bad shape, 404 for a well-formed id that does not exist.
8. An exception needs a line in the [exceptions](#exceptions) list naming the boundary and the reason.

Reference pattern (query):

```ts
const QueueQuery = z.strictObject({
  reason: z.enum(QUEUE_REASONS).optional(),
  generationRunId: z.string().min(1).optional(),
});
const query = QueueQuery.safeParse(c.req.query());
if (!query.success) return c.json({ message: z.prettifyError(query.error) }, 400);
```

### Comments

1. Allowed: a one-line `// why:` comment for an invariant the types cannot express, a workaround for an external bug or quirk, the unit or format of a value, or a safety warning. Also licence headers, and tool directives (`@ts-expect-error`, `eslint-disable`) that carry a reason.
2. Banned: JSDoc that restates a name or signature; links to docs, ADRs, issues or pull requests; section dividers; commented-out code; TODO and FIXME; history ("was X before", "kept for Y"); design-name references such as Ma or Tide.
3. Tests: `describe` and `it` names are the documentation. No comments.
4. CSS and shell scripts follow the same rules.
5. At most 5 comments per file.

### Exceptions

An exception is one line here: the boundary, the field, and why strictness does not apply. Unknown fields in a third-party dataset are one such decision, made in the Import ticket. There are no other exceptions yet.

## Enforcement

- A ratchet gate in CI (the next ticket in this set) counts violations of both rule sets and fails when a count rises. Existing violations may only fall.
- Every input rule has a mutation check: mutator removes the guard (for example swaps `z.strictObject` for `z.object`, or drops a bound) and a test must fail.
- The comment rules are checked by the same gate: comment count per file, banned patterns, and comments in test files.

## Alternatives considered

- **Lenient parsing with defaults.** Fewer 400s, but bad input becomes valid-looking data and the failure shows up far from its cause.
- **Strip unknown keys.** Tolerates client drift, but hides typos and lets a misspelled optional field pass as absent.
- **Comments as design memory.** Links and history rot; the commit log and ADRs already hold them, and code that needs a link to be understood should be rewritten.
- **Review-only enforcement.** The supervisor does not review code, so a rule without a gate is not a rule.
