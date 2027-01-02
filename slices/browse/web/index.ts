import type { WebPart } from "@ibbun/slice";
import { levelIn } from "@ibbun/ui";
import { BrowseScreen, ItemScreen, levelPath } from "./screens.tsx";

export const routes: WebPart["routes"] = [
  { path: "/browse", component: BrowseScreen, reads: ({ search }) => [levelPath(levelIn(search))] },
  { path: "/browse/items/:id", component: ItemScreen },
];
