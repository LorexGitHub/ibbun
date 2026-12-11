import type { Authoring } from "@ibbun/content-graph/authoring";
import { MergeProposalDetail } from "../kinds/proposals/queue.ts";
import { parseStrict } from "../parse.ts";

export const heldForMerge = async (auth: Authoring): Promise<Set<string>> => {
  const held = new Set<string>();
  for (const { detail } of await auth.queue({ reason: "merge proposal" })) {
    const { tanosId } = parseStrict(MergeProposalDetail, detail, "merge proposal detail");
    if (tanosId) held.add(tanosId);
  }
  return held;
};
