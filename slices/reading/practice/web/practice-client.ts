import { accept, fetchJson, postJson } from "../../web/api.ts";
import { Library, PracticeOptions, PracticeResult, TextView, type PracticeRequest } from "../contract.ts";

export const loadOptions = async () => accept(PracticeOptions, await fetchJson("/practice/options"));

export const loadLibrary = async () => accept(Library, await fetchJson("/practice/texts"));

export const loadPracticeText = async (id: string) => accept(TextView, await fetchJson(`/practice/texts/${id}`));

export const generate = async (request: PracticeRequest) => accept(PracticeResult, await postJson("/practice/texts", request));
