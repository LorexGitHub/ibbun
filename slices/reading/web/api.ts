import type { OpenedAt } from "@ibbun/slice";
import type { z } from "zod";
import { EpisodeLists, LookupView, MarkRequest, MetIn, ReadResult, TextView, type LookupRequest } from "../contract.ts";

const BASE = "/api/reading";

export const fetchJson = async (path: string, init?: RequestInit): Promise<unknown> => {
  const response = await fetch(`${BASE}${path}`, init);
  if (!response.ok) throw new Error(`reading ${path}: ${response.status}`);
  return response.json();
};

export const accept = <S extends z.ZodType>(schema: S, value: unknown): z.infer<S> => {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error("the server answered with an unexpected shape");
  return result.data;
};

const EPISODES = "/episodes";

const batchText = (id: string) => `/batch-texts/${id}`;

export const episodesReads = () => [BASE + EPISODES];

export const batchTextReads = ({ params: { id } }: OpenedAt) => (id ? [BASE + batchText(id)] : []);

export const loadEpisodes = async () => accept(EpisodeLists, await fetchJson(EPISODES));

export const loadMetIn = async (id: string) => accept(MetIn, await fetchJson(`/met/${id}`));

export const loadBatchText = async (id: string) => accept(TextView, await fetchJson(batchText(id)));

export const loadPassage = async (id: string) => accept(TextView, await fetchJson(`/passages/${id}`));

export const postJson = (path: string, body: unknown) =>
  fetchJson(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const lookUp = async (request: LookupRequest) => accept(LookupView, await postJson("/lookups", request));

export const markRead = async (id: string) => accept(ReadResult, await postJson(`/batch-texts/${id}/read`, {}));

export const saveMark = async (id: string, mark: MarkRequest) => {
  accept(MarkRequest, await postJson(`/batch-texts/${id}/marks`, mark));
};
