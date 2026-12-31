import type { Graph } from "./graph.ts";
import { LICENCES, type Licence } from "./schema.ts";
import type { Dataset } from "./authoring/snapshot/types.ts";

export type LicenceTerms = { name: string; shareAlike: boolean; inline: boolean; credited: boolean };

export const LICENCE_TERMS: Record<Licence, LicenceTerms> = {
  edrdg: { name: "EDRDG Licence (CC BY-SA 4.0)", shareAlike: true, inline: false, credited: true },
  "cc-by-sa-4.0": { name: "CC BY-SA 4.0", shareAlike: true, inline: true, credited: true },
  "cc-by-sa-3.0": { name: "CC BY-SA 3.0", shareAlike: true, inline: false, credited: true },
  "cc-by-2.0-fr": { name: "CC BY 2.0 FR", shareAlike: false, inline: true, credited: true },
  "cc-by-4.0": { name: "CC BY 4.0", shareAlike: false, inline: false, credited: true },
  "cc-by": { name: "CC BY", shareAlike: false, inline: false, credited: true },
  "bsd-3-clause": { name: "BSD-3-Clause", shareAlike: false, inline: false, credited: true },
  voicevox: { name: "VOICEVOX voice terms", shareAlike: false, inline: true, credited: true },
  cc0: { name: "CC0", shareAlike: false, inline: false, credited: false },
  ibbun: { name: "ibbun-owned", shareAlike: false, inline: false, credited: false },
};

export const isLicence = (value: unknown): value is Licence => (LICENCES as readonly unknown[]).includes(value);

export const parseLicence = (value: unknown): Licence => {
  if (!isLicence(value)) throw new Error(`licence ${JSON.stringify(value)} is not on the approved list`);
  return value;
};

export type Credit = { licence: Licence; licenceName: string; dataset: string | null; author: string | null; url: string | null; inline: boolean };

export type Attribution = Credit[];

type Provenance = Graph["provenance"][number];

export const recordProvenance = (graph: Graph): Map<string, string> => {
  const links = new Map<string, string>();
  for (const rows of Object.values(graph) as object[][]) {
    for (const row of rows) {
      const r = row as { id?: string; provenanceId?: string };
      if (r.id && r.provenanceId) links.set(r.id, r.provenanceId);
    }
  }
  return links;
};

const creditKey = (c: Credit) => JSON.stringify([c.licence, c.dataset, c.author, c.url]);

const dedupe = (credits: Credit[]) =>
  [...new Map(credits.map((c) => [creditKey(c), c])).values()].sort((a, b) => creditKey(a).localeCompare(creditKey(b), "en"));

type Lookup = { provenance: Map<string, Provenance>; datasets: Map<string, string>; links: Map<string, string> };

const provenanceOf = (l: Lookup, recordId: string) => {
  const id = l.links.get(recordId);
  return id === undefined ? undefined : l.provenance.get(id);
};

const datasetOf = (l: Lookup, importRunId: string) => {
  const dataset = l.datasets.get(importRunId);
  return dataset === undefined ? null : dataset;
};

const inputsOf = (l: Lookup, p: Provenance, seen: Set<string>) =>
  p.inputs.map((recordId) => provenanceOf(l, recordId)).filter((input): input is Provenance => input !== undefined && !seen.has(input.id));

const ownCredit = (l: Lookup, p: Provenance): Credit[] => {
  const terms = LICENCE_TERMS[p.licence];
  if (!terms.credited) return [];
  const dataset = p.source.kind === "import" ? datasetOf(l, p.source.importRunId) : null;
  return [{ licence: p.licence, licenceName: terms.name, dataset, author: p.author, url: p.sourceUrl, inline: terms.inline }];
};

const licenceOfProvenance = (l: Lookup, p: Provenance, seen: Set<string>): Licence => {
  const path = new Set(seen).add(p.id);
  const inputs = inputsOf(l, p, path).map((input) => licenceOfProvenance(l, input, path));
  if (!inputs.length) return p.licence;
  return [p.licence, ...inputs].some((licence) => LICENCE_TERMS[licence].shareAlike) ? "cc-by-sa-4.0" : "ibbun";
};

const creditsOfProvenance = (l: Lookup, p: Provenance, seen: Set<string>): Credit[] => {
  const path = new Set(seen).add(p.id);
  return [...ownCredit(l, p), ...inputsOf(l, p, path).flatMap((input) => creditsOfProvenance(l, input, path))];
};

export const licensing = (graph: Graph, links: Map<string, string> = recordProvenance(graph)) => {
  const l: Lookup = {
    provenance: new Map(graph.provenance.map((p) => [p.id, p])),
    datasets: new Map(graph.importRun.map((r) => [r.id, r.dataset])),
    links,
  };
  return {
    licenceOf(recordId: string): Licence | null {
      const p = provenanceOf(l, recordId);
      return p ? licenceOfProvenance(l, p, new Set()) : null;
    },
    attributionOf(recordIds: string[]): Attribution {
      return dedupe(recordIds.flatMap((id) => {
        const p = provenanceOf(l, id);
        return p ? creditsOfProvenance(l, p, new Set()) : [];
      }));
    },
  };
};

export type Source = { dataset: Dataset | "jmnedict" | "kradfile" | "jmdict-furigana" | "hanabira"; name: string; licence: Licence; url: string };

export const SOURCES: Source[] = [
  { dataset: "jmdict", name: "JMdict", licence: "edrdg", url: "https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project" },
  { dataset: "kanjidic", name: "KANJIDIC2", licence: "edrdg", url: "https://www.edrdg.org/wiki/index.php/KANJIDIC_Project" },
  { dataset: "jmnedict", name: "JMnedict", licence: "edrdg", url: "https://www.edrdg.org/enamdict/enamdict_doc.html" },
  { dataset: "kradfile", name: "KRADFILE", licence: "edrdg", url: "https://www.edrdg.org/krad/kradinf.html" },
  { dataset: "jmdict-furigana", name: "JmdictFurigana", licence: "edrdg", url: "https://github.com/Doublevil/JmdictFurigana" },
  { dataset: "tatoeba", name: "Tatoeba", licence: "cc-by-2.0-fr", url: "https://tatoeba.org/" },
  { dataset: "tanos", name: "Jonathan Waller's JLPT Resources (Tanos)", licence: "cc-by", url: "http://www.tanos.co.uk/jlpt/" },
  { dataset: "yomitan", name: "yomitan-jlpt-vocab (stephenmk)", licence: "cc-by-sa-4.0", url: "https://github.com/stephenmk/yomitan-jlpt-vocab" },
  { dataset: "hanabira", name: "hanabira", licence: "cc-by-4.0", url: "https://hanabira.org/" },
];

export type CreditsEntry = {
  name: string;
  licence: Licence;
  licenceName: string;
  url: string;
  version: string | null;
  appliedAt: Date | null;
};

export const creditsOf = (graph: Pick<Graph, "importRun">): CreditsEntry[] => {
  const live = (dataset: string) =>
    graph.importRun
      .filter((r) => r.dataset === dataset && r.appliedAt !== null)
      .sort((a, b) => a.appliedAt!.getTime() - b.appliedAt!.getTime())
      .at(-1);
  return SOURCES.map((s) => {
    const run = live(s.dataset);
    return { name: s.name, licence: s.licence, licenceName: LICENCE_TERMS[s.licence].name, url: s.url, version: run ? run.upstreamVersion : null, appliedAt: run ? run.appliedAt : null };
  });
};
