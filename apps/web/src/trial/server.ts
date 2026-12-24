import { createMemoryAuth } from "@ibbun/learner/memory";
import { createMemory } from "@ibbun/shared";
import { loadTrialParts, type Slice } from "@ibbun/slice";
import { Hono } from "hono";
import type { Handler } from "./gate.ts";

// why: without a content-length Hono rebuilds the request around a ReadableStream, which Safari refuses
const withLength = async (request: Request): Promise<Request> => {
  const { byteLength } = await request.clone().arrayBuffer();
  const headers = new Headers(request.headers);
  headers.set("content-length", String(byteLength));
  return Object.defineProperty(request, "headers", { value: headers });
};

export const createTrialServer = async (slices: Slice[]): Promise<Handler> => {
  const memory = createMemory();
  const { sessions, authHandler } = await createMemoryAuth(memory);
  const app = new Hono();
  app.notFound((c) => c.json({ message: "This is not part of the trial." }, 404));
  app.onError((error, c) => {
    console.error(error);
    return c.json({ message: "Something went wrong in the trial." }, 500);
  });
  app.all("/api/auth/*", (c) => authHandler(c.req.raw));
  for (const { slice, part } of await loadTrialParts(slices, { memory, sessions })) app.route(`/api/${slice.name}`, part.api);
  return async (request) => app.fetch(await withLength(request));
};
