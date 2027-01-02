import type { Hono } from "hono";
import type { ComponentType } from "react";
import { z } from "zod";
import type { SessionResolver } from "@ibbun/auth";
import type { Db } from "@ibbun/db";
import type { JobHandler } from "@ibbun/jobs";
import type { Memory } from "@ibbun/shared";

const PLACES = ["home", "study", "practice", "library", "account", "supervisor"] as const;
export type Place = (typeof PLACES)[number];

const text = (max: number) => z.string().min(1).max(max).refine((s) => s.trim() === s, "must not be blank or padded");

const routePath = z.string().regex(/^\/[A-Za-z0-9\-_/:*]{0,200}$/, "must be an absolute path");

const NavEntrySchema = z.strictObject({
  label: text(40),
  path: z.string().regex(/^\/[A-Za-z0-9\-_/]{0,200}$/, "must be an absolute path"),
  place: z.enum(PLACES),
  blurb: text(200),
  rank: z.number().int().min(-1000).max(1000).optional(),
  glyph: text(4).optional(),
  ja: z.strictObject({ label: text(40), blurb: text(200) }).optional(),
  session: z.union([z.boolean(), z.array(routePath).min(1).max(20)]).optional(),
});
export type NavEntry = z.infer<typeof NavEntrySchema>;

const isFunction = (v: unknown) => typeof v === "function";
const isComponent = (v: unknown) => isFunction(v) || (typeof v === "object" && v !== null && "$$typeof" in v);

export type OpenedAt = { search: string; params: Readonly<Record<string, string | undefined>> };
const OpeningReads = z.custom<(at: OpenedAt) => string[]>(isFunction, "must be a function").optional();

const WebRouteSchema = z.strictObject({
  path: routePath,
  component: z.custom<ComponentType>(isComponent, "must be a component"),
  reads: OpeningReads,
});
const WidgetSchema = z.strictObject({
  slot: text(60),
  component: z.custom<ComponentType>(isComponent, "must be a component"),
  reads: OpeningReads,
});
export type WebRoute = z.infer<typeof WebRouteSchema>;
export type Widget = z.infer<typeof WidgetSchema>;

const JobHandlerSchema = z.custom<JobHandler>(
  (v) => typeof v === "object" && v !== null && "contract" in v && "handle" in v && isFunction((v as { handle: unknown }).handle),
  "must be a job handler",
);

// why: a slice hands over its whole server or web module, whose other exports are test hooks or screens, so unknown keys are allowed.
const ApiSchema = z.custom<Hono>((v) => typeof v === "object" && v !== null && isFunction((v as { fetch: unknown }).fetch), "must be a Hono app");
const ServerPartSchema = z.looseObject({
  api: ApiSchema.optional(),
  jobs: z.array(JobHandlerSchema).max(100).optional(),
});
const WebPartSchema = z.looseObject({
  routes: z.array(WebRouteSchema).max(100).optional(),
  widgets: z.array(WidgetSchema).max(100).optional(),
});

export type ServerContext = { db: Db; sessions: SessionResolver };
const TrialPartSchema = z.strictObject({ api: ApiSchema });
export type TrialContext = { memory: Memory; sessions: SessionResolver };
export type TrialPart = z.infer<typeof TrialPartSchema>;
export type ServerPart = z.infer<typeof ServerPartSchema>;
export type WebPart = z.infer<typeof WebPartSchema>;

const SliceSchema = z.strictObject({
  name: z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/, "must be lower-case letters, digits and dashes"),
  nav: NavEntrySchema.optional(),
  server: z.custom<(ctx: ServerContext) => Promise<ServerPart>>(isFunction, "must be a function").optional(),
  trial: z.custom<(ctx: TrialContext) => Promise<TrialPart>>(isFunction, "must be a function").optional(),
  web: z.custom<() => Promise<WebPart>>(isFunction, "must be a function").optional(),
});
export type Slice = z.infer<typeof SliceSchema>;

const parse = <T extends z.ZodType>(schema: T, value: unknown, what: string): z.output<T> => {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(`${what}: ${z.prettifyError(result.error)}`);
  return result.data;
};

export const defineSlice = (slice: Slice): Slice => parse(SliceSchema, slice, "invalid slice registration");

export const parseWebPart = (slice: Slice, part: unknown): WebPart => parse(WebPartSchema, part, `slice "${slice.name}" web part`);

export const checkSlices = (slices: Slice[]): Slice[] => {
  const names = new Set<string>();
  for (const slice of slices) {
    const { name } = defineSlice(slice);
    if (names.has(name)) throw new Error(`two slices are called "${name}"`);
    names.add(name);
  }
  return [...slices].sort((a, b) => a.name.localeCompare(b.name));
};

export const loadServerParts = async (
  slices: Slice[],
  ctx: ServerContext,
): Promise<{ slice: Slice; part: ServerPart }[]> =>
  Promise.all(
    slices.map(async (slice) => {
      const part = await slice.server?.(ctx);
      return { slice, part: part === undefined ? {} : parse(ServerPartSchema, part, `slice "${slice.name}" server part`) };
    }),
  );

export const loadTrialParts = async (slices: Slice[], ctx: TrialContext): Promise<{ slice: Slice; part: TrialPart }[]> =>
  Promise.all(
    slices.flatMap((slice) =>
      slice.trial ? [slice.trial(ctx).then((part) => ({ slice, part: parse(TrialPartSchema, part, `slice "${slice.name}" trial part`) }))] : [],
    ),
  );
