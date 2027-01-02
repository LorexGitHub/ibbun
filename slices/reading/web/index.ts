import type { WebPart, Widget } from "@ibbun/slice";
import { PracticeScreen, PracticeTextScreen } from "../practice/web/PracticeScreens.tsx";
import { batchTextReads, episodesReads } from "./api.ts";
import { MetInStories } from "./MetInStories.tsx";
import { BatchTextScreen, EpisodesScreen, PassageScreen } from "./screens.tsx";

export const routes: WebPart["routes"] = [
  { path: "/reading", component: EpisodesScreen, reads: episodesReads },
  { path: "/reading/texts/:id", component: BatchTextScreen, reads: batchTextReads },
  { path: "/reading/passages/:id", component: PassageScreen },
  { path: "/reading/practice", component: PracticeScreen },
  { path: "/reading/practice/:id", component: PracticeTextScreen },
];

export const widgets: Widget[] = [{ slot: "item-texts", component: MetInStories }];
