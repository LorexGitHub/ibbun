import { z } from "zod";
import type { Authoring } from "@ibbun/content-graph/authoring";

const Proposal = z.object({ tanosId: z.string().nullable() });

/**
 * The Tanos Grammar Points whose merge proposal is still open in the queue. Generating fields for one now would
 * write them twice, once on it and once on the hanabira point it is about to be merged into (ADR 0022).
 */
export const heldForMerge = async (auth: Authoring): Promise<Set<string>> => {
  const held = new Set<string>();
  for (const { detail } of await auth.queue({ reason: "merge proposal" })) {
    const proposal = Proposal.safeParse(detail);
    if (proposal.success && proposal.data.tanosId) held.add(proposal.data.tanosId);
  }
  return held;
};
