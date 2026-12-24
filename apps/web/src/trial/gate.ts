export type Handler = (request: Request) => Promise<Response>;

export const createGate = (send: typeof fetch, origin: string) => {
  let answer: Handler | undefined;
  return {
    fetch: (async (input, init) => {
      if (!answer) return send(input, init);
      const request = new Request(input, init);
      const url = new URL(request.url);
      return url.origin === origin && url.pathname.startsWith("/api/") ? answer(request) : send(request);
    }) as typeof fetch,
    open(handler: Handler) {
      answer = handler;
    },
  };
};
