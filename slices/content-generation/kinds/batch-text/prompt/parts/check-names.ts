import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import type { Name } from "./schema.ts";

const PERSON = ["&surname;", "&masc;", "&fem;", "&given;"];

const all = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((m) => m[1]!);

const readsAs = (entry: string, { text, reading }: Name) =>
  all(entry, "keb").includes(text) &&
  PERSON.some((type) => entry.includes(`<name_type>${type}</name_type>`)) &&
  all(entry, "reb").includes(reading);

export const unproven = (names: readonly Name[], jmnedict: string): Name[] => {
  const entries = jmnedict.split("</entry>");
  return names.filter((name) => name.style === "japanese" && !entries.some((entry) => readsAs(entry, name)));
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const names: Name[] = JSON.parse(readFileSync(new URL("./names.json", import.meta.url), "utf8"));
  const bad = unproven(names, gunzipSync(readFileSync(process.argv[2]!)).toString("utf8"));
  console.log(bad.length ? `Not in JMnedict: ${bad.map((n) => `${n.text} (${n.reading})`).join(", ")}` : "Every Japanese name has its reading in JMnedict.");
  process.exitCode = bad.length ? 1 : 0;
}
