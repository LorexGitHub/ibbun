import type { WebRoute, Widget } from "@ibbun/slice";
import { LevelScreen } from "./level.tsx";
import { NextUp, openingReads } from "./next-up.tsx";

export const widgets: Widget[] = [{ slot: "home-beside", component: NextUp, reads: openingReads }];

export const routes: WebRoute[] = [{ path: "/level/:level", component: LevelScreen }];
