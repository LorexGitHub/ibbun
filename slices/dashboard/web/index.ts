import type { WebRoute, Widget } from "@ibbun/slice";
import { LevelScreen } from "./level.tsx";
import { TodayWidget } from "./today.tsx";

export const widgets: Widget[] = [{ slot: "home", component: TodayWidget }];

export const routes: WebRoute[] = [{ path: "/level/:level", component: LevelScreen }];
