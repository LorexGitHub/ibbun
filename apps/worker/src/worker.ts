import type { JobHandler, Jobs } from "@ibbun/jobs";
import { checkSlices, loadServerParts, type ServerContext, type Slice } from "@ibbun/slice";
import { z } from "zod";

const Cron = z.string().min(1).max(100).regex(/^\S+( \S+){4,5}$/);

export const jobHandlers = async (slices: Slice[], ctx: ServerContext): Promise<JobHandler[]> =>
  (await loadServerParts(checkSlices(slices), ctx)).flatMap(({ part: { jobs = [] } }) => jobs);

const checkedSchedule = ({ contract, schedule }: JobHandler) => {
  if (!schedule) return undefined;
  const cron = Cron.safeParse(schedule.cron);
  const payload = contract.payload.safeParse(schedule.payload);
  if (!cron.success) throw new Error(`invalid schedule for ${contract.name}:\n${z.prettifyError(cron.error)}`);
  if (!payload.success) throw new Error(`invalid schedule payload for ${contract.name}:\n${z.prettifyError(payload.error)}`);
  return { cron: cron.data, payload: schedule.payload };
};

export const startWorker = async (jobs: Jobs, slices: Slice[], ctx: ServerContext): Promise<string[]> => {
  const handlers = await jobHandlers(slices, ctx);
  const schedules = handlers.map(checkedSchedule);
  await jobs.work(handlers);
  for (const [i, schedule] of schedules.entries()) if (schedule) await jobs.schedule(handlers[i]!.contract, schedule.cron, schedule.payload);
  return handlers.map((h) => h.contract.name);
};
