import type { WebRoute, Widget } from "@ibbun/slice";
import { Welcome } from "./auth-screens.tsx";
import { BoxDoor, DOOR_PATHS } from "./BoxDoor.tsx";
import { Settings } from "./settings.tsx";

export const routes: WebRoute[] = [
  ...DOOR_PATHS.map((path) => ({ path, component: BoxDoor })),
  { path: "/settings", component: Settings },
];

export const widgets: Widget[] = [{ slot: "welcome", component: Welcome }];
