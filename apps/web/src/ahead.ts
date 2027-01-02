export const FRESH_MS = 5000;

type Early = { answer: Promise<Response>; since: number };

const methodOf = (input: RequestInfo | URL, init?: RequestInit) => (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();

export const createAhead = (send: typeof fetch, origin: string) => {
  const early = new Map<string, Early>();
  let saving = 0;
  const addressOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : input, origin).href;

  const save = async (input: RequestInfo | URL, init?: RequestInit) => {
    early.clear();
    saving++;
    try {
      return await send(input, init);
    } finally {
      saving--;
    }
  };

  const read = (input: RequestInfo | URL, init?: RequestInit) => {
    const address = addressOf(input);
    const found = early.get(address);
    early.delete(address);
    return found && Date.now() - found.since <= FRESH_MS ? found.answer : send(input, init);
  };

  return {
    fetch: (async (input, init) => (methodOf(input, init) === "GET" ? read(input, init) : save(input, init))) as typeof fetch,
    start(paths: string[]) {
      early.clear();
      // why: a read that overtakes a save would show the Learner the state before it
      if (saving > 0) return;
      for (const path of paths) {
        const answer = send(path);
        answer.catch(() => undefined);
        early.set(addressOf(path), { answer, since: Date.now() });
      }
    },
  };
};
