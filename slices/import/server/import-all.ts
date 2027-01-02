import { FIXTURE_PROVENANCE_ID } from "@ibbun/content-graph/authoring";
import type { Levels } from "@ibbun/content-graph/levels";
import { rebuildDerivedLinks } from "../sources/derived-links/index.ts";
import { applyEditorialLevels } from "../sources/editorial-levels/index.ts";
import { runGrammarSeed, type GrammarSeedDeps } from "../sources/grammar-seed/index.ts";
import { publishHanabira } from "../sources/grammar-seed/publish.ts";
import { runMatchers, type MatcherRunsDeps } from "../sources/matcher-runs/index.ts";
import { applySampleStories, samplesLine } from "../sources/sample-stories/index.ts";
import type { Refresh } from "./jobs.ts";
import { runImport, type ImportDeps } from "./run.ts";

export type Everything = { imports: ImportDeps; refreshes: Refresh[]; grammarSeed: GrammarSeedDeps; matcherRuns: MatcherRunsDeps; levels: Levels };

// why: a first import is released whatever the breaker says, and its preview would hold the whole dataset in memory
const firstOrLater = async (imports: ImportDeps, source: Refresh["source"], say: (line: string) => void) => {
  const first = (await imports.authoring.rows("importRun", { dataset: source.dataset, status: "applied" })).length === 0;
  const outcome = await runImport(imports, source, { release: first });
  if (first) say(`${source.dataset}: first import, released from the circuit breaker`);
  return outcome;
};

export const importEverything = async ({ imports, refreshes, grammarSeed, matcherRuns, levels }: Everything, say: (line: string) => void): Promise<void> => {
  if ((await imports.authoring.rows("provenance", { id: FIXTURE_PROVENANCE_ID })).length) {
    throw new Error("this database holds the N5 fixture; the real content needs a database without it (see the README)");
  }
  for (const { source } of refreshes) {
    const { upstreamVersion, report } = await firstOrLater(imports, source, say);
    const { added, changed, retired } = report.counts;
    say(`${source.dataset} ${upstreamVersion}: ${report.status}, ${added} added, ${changed} changed, ${retired} retired`);
    for (const reason of report.tripped) say(`${source.dataset}: held by the circuit breaker, ${reason}`);
  }
  say(`grammar seed: ${(await runGrammarSeed(grammarSeed)) ? "seeded" : "already seeded"}`);
  const published = await publishHanabira(grammarSeed);
  say(`hanabira review: ${published.examples} Examples published on ${published.points} Grammar Points, ${published.corrected} corrected, ${published.retired} repeats retired, ${published.rules} Matcher Rules set`);
  if (published.unmatched.length) say(`hanabira review: Matcher Rules that miss their Sentences: ${published.unmatched.join(", ")}`);
  say(samplesLine(await applySampleStories(grammarSeed.transact)));
  const links = await rebuildDerivedLinks(imports);
  say(`derived links: ${links.added} added, ${links.removed} removed`);
  const editorial = await applyEditorialLevels(imports.authoring);
  say(`editorial levels: ${editorial.added} added${editorial.missing.length ? `, not in the graph: ${editorial.missing.join(", ")}` : ""}`);
  const rebuilt = await levels.rebuild();
  say(`levels: ${rebuilt.changedLevels} changed`);
  const matched = await runMatchers(matcherRuns);
  say(`matchers: ${matched.proposed} links proposed, ${matched.requested} Generation Requests opened`);
};

export const timedSay = (log: (line: string) => void, clock: () => number): ((line: string) => void) => {
  let last = clock();
  return (line) => {
    const now = clock();
    log(`${line} (${((now - last) / 1000).toFixed(1)} s)`);
    last = now;
  };
};
