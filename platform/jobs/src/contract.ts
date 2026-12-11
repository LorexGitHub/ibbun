import { z } from "zod";
import { Cron } from "croner";
import { JobName } from "./records.ts";

export type JobContract<S extends z.ZodType = z.ZodType> = { readonly name: string; readonly payload: S };

const validName = (name: string): string => {
  const parsed = JobName.safeParse(name);
  if (!parsed.success) throw new Error(`job name: ${z.prettifyError(parsed.error)}`);
  return name;
};

export const defineJob = <S extends z.ZodType>(name: string, payload: S): JobContract<S> => ({ name: validName(name), payload });

export const assertCron = (cron: string): void => {
  new Cron(cron, { timezone: "UTC", paused: true }).stop();
};

export type Schedule<S extends z.ZodType = z.ZodType> = { readonly cron: string; readonly payload: z.input<S> };

export type JobHandler<S extends z.ZodType = z.ZodType> = {
  readonly contract: JobContract<S>;
  readonly handle: (payload: z.output<S>) => Promise<void>;
  readonly schedule?: Schedule<S>;
};

export const handler = <S extends z.ZodType>(
  contract: JobContract<S>,
  handle: (payload: z.output<S>) => Promise<void>,
  schedule?: Schedule<S>,
): JobHandler<S> => ({ contract, handle, schedule });

export interface Jobs {
  enqueue<S extends z.ZodType>(contract: JobContract<S>, payload: z.input<S>): Promise<void>;
  schedule<S extends z.ZodType>(contract: JobContract<S>, cron: string, payload: z.input<S>): Promise<void>;
  work(handlers: JobHandler[]): Promise<void>;
  stop(): Promise<void>;
}
