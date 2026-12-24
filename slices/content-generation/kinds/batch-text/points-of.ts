import type { Authoring } from "@ibbun/content-graph/authoring";
import type { StudyItemId } from "@ibbun/shared";
import { InvalidReason } from "../passage/reason.ts";
import { POINTS, poolFor, type Point, type PointPools } from "./prompt/index.ts";

const pointOf = async (auth: Authoring, id: StudyItemId, pools: PointPools): Promise<Point> => {
  const sourceKeys = (await auth.rows("sourceKey", { recordId: id })).map((k) => `${k.dataset}:${k.upstreamKey}`);
  const pool = poolFor([id, ...sourceKeys], pools);
  if (!pool) throw new InvalidReason(`no prompt pool for Grammar Point ${id} (${sourceKeys.join(", ") || "no source key"})`);
  return { id, ...pool };
};

export const pointsOf = (auth: Authoring, ids: readonly StudyItemId[], pools: PointPools = POINTS): Promise<Point[]> =>
  Promise.all(ids.map((id) => pointOf(auth, id, pools)));
