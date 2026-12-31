import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { parseStrict } from "../../../../parse.ts";
import everyday from "./everyday.json" with { type: "json" };
import extras from "./extras.json" with { type: "json" };
import names from "./names.json" with { type: "json" };
import shapes from "./shapes.json" with { type: "json" };
import { Extras, Name, PlotShape, World } from "./schema.ts";

export type { Extras, Name, Place, PlotShape, ThemeWord, World } from "./schema.ts";

// why: the folder is read, so a new World needs no shared edit; the Lambda build copies it beside the bundle
const FOLDER = join(import.meta.dirname, "worlds");

const fiction = readdirSync(FOLDER)
  .filter((file) => file.endsWith(".json"))
  .sort()
  .map((file) => parseStrict(World, JSON.parse(readFileSync(join(FOLDER, file), "utf8")), file));

export type Parts = { worlds: readonly World[]; shapes: readonly PlotShape[]; extras: Extras; names: readonly Name[] };

export const PARTS: Parts = {
  worlds: [parseStrict(World, everyday, "everyday.json"), ...fiction],
  shapes: parseStrict(z.array(PlotShape).min(1).max(50), shapes, "shapes.json"),
  extras: parseStrict(Extras, extras, "extras.json"),
  names: parseStrict(z.array(Name).min(1).max(1000), names, "names.json"),
};
