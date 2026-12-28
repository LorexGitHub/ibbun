import type { WebRoute, Widget } from "@ibbun/slice";
import { LevelScreen } from "./level.tsx";
import { NextUp } from "./next-up.tsx";

export const widgets: Widget[] = [{ slot: "home-beside", component: NextUp }];

export const routes: WebRoute[] = [{ path: "/level/:level", component: LevelScreen, look: "karuta" }];
