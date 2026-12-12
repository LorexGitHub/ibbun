import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkFile, countByFolder, improvements, isScanned, parseBaseline, regressions, serializeBaseline, type Violation } from "./strict-rules.ts";

const root = resolve(import.meta.dirname, "../..");
const baselinePath = join(root, "scripts/gates/strict-baseline.json");

const listed = spawnSync("git", ["ls-files", "-z", "--cached"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
if (listed.status !== 0) throw new Error(`git ls-files exited ${listed.status}`);

const files = [...new Set(listed.stdout.split("\0").filter(Boolean))].filter((file) => isScanned(file) && existsSync(join(root, file)));
const violations: Violation[] = files.flatMap((file) => checkFile(file, readFileSync(join(root, file), "utf8")));
const actual = countByFolder(violations);

if (process.argv.includes("--write-baseline")) {
  writeFileSync(baselinePath, serializeBaseline(actual));
  console.log(`Wrote ${baselinePath} from ${violations.length} violations in ${files.length} files`);
} else {
  const baseline = existsSync(baselinePath) ? parseBaseline(readFileSync(baselinePath, "utf8")) : {};
  const failed = regressions(actual, baseline);
  for (const { folder, rule, allowed, actual: count } of failed) {
    console.log(`\n${folder}: ${rule} ${count} > baseline ${allowed}`);
    for (const v of violations.filter((v) => v.rule === rule && countByFolder([v])[folder])) console.log(`  ${v.file}:${v.line}  ${v.rule}`);
  }
  const stale = improvements(actual, baseline);
  for (const { folder, rule, allowed, actual: count } of stale) console.log(`stale: ${folder} ${rule} is ${count}, baseline ${allowed}`);
  if (failed.length) console.log(`\nstrict gate failed: ${failed.length} folder/rule pairs over baseline`);
  if (stale.length) console.log(`\nstrict gate failed: ${stale.length} folder/rule pairs under baseline; run pnpm gate:strict --write-baseline and commit it`);
  if (!failed.length && !stale.length) console.log(`strict gate passed: ${violations.length} violations, matching the baseline`);
  process.exitCode = failed.length || stale.length ? 1 : 0;
}
