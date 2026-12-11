import type { JlptLevel } from "@ibbun/shared";

export type TanosEntry = { key: string; level: JlptLevel; title: string };

const LINK = /<a[^>]*grammarid=(\d+)"[^>]*>([^<]+)<\/a>/g;

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity]!);

export const parseTanos = (level: JlptLevel, html: string): TanosEntry[] =>
  [...html.matchAll(LINK)].map(([, id, title]) => ({ key: id!, level, title: decode(title!).trim() }));
