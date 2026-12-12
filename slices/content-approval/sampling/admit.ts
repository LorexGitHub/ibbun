import type { Rec } from "../src/drafts.ts";
import { newSample, openFor, type Context } from "./context.ts";
import { draw } from "./rules.ts";
import type { SampleKind } from "./types.ts";

export type Approval = {
  kind: SampleKind;
  model: string;
  rubricVersion: string;
  primary: Rec;
  unit: Rec[];
  requestId: string;
};

export const admit = async (c: Context, approval: Approval): Promise<"approve" | "hold"> => {
  const { kind, model, rubricVersion, primary, unit, requestId } = approval;
  const state = await c.store.state(kind);
  const reviewer = { model, rubricVersion, requestId };
  if (state.paused) {
    if (!(await openFor(c, primary.id))) await c.store.add(newSample(c, { kind, reason: "held", primary, unit, ...reviewer }));
    return "hold";
  }
  const drawn = draw(state, `${model}/${rubricVersion}`, c.config, c.random);
  await c.store.saveState(drawn.state);
  if (drawn.reason) await c.store.add(newSample(c, { kind, reason: drawn.reason, primary, unit, ...reviewer }));
  return "approve";
};
