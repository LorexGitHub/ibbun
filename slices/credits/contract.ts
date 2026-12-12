import { z } from "zod";

export const CreditEntry = z.strictObject({
  name: z.string().trim().min(1).max(200),
  licenceName: z.string().trim().min(1).max(200),
  url: z.url({ protocol: /^https?$/ }).max(2048),
  version: z.string().trim().min(1).max(100).nullable(),
  appliedAt: z.iso.datetime().nullable(),
});
export type CreditEntry = z.infer<typeof CreditEntry>;

export const CreditsResponse = z.strictObject({ credits: z.array(CreditEntry).max(100) });
export type CreditsResponse = z.infer<typeof CreditsResponse>;

export const CreditsQuery = z.strictObject({});
