import type { WebRoute, Widget } from "@ibbun/slice";
import { BoxDoor, ROUTED_DOORS } from "./BoxDoor.tsx";
import { Settings } from "./settings.tsx";

export const routes: WebRoute[] = [
  ...ROUTED_DOORS.map((path) => ({ path, component: BoxDoor })),
  { path: "/settings", component: Settings },
];

export const widgets: Widget[] = [{ slot: "welcome", component: BoxDoor }];
