import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { missingLicences } from "./gates.ts";

const file = resolve(import.meta.dirname, "../../apps/web/dist/licences.txt");
const missing = missingLicences(readFileSync(file, "utf8"), ["three", "shadcn", "tailwindcss"]);

console.log(missing.length ? `licences gate failed: ${file} has no entry for ${missing.join(", ")}` : "licences gate passed");
process.exitCode = missing.length ? 1 : 0;
