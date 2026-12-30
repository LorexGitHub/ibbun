// why: the showcase writes stories only, so its worker needs no login secret and answers no import job
export const SHOWCASE_WORKER_SLICES: readonly string[] = ["content-generation", "content-approval"];

export const workerLambda = { timeoutSeconds: 900, reservedConcurrency: 5, batchSize: 1 } as const;
