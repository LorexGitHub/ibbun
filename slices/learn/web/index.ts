import { openingReads } from "./learn-client.ts";
import { LearnScreen } from "./LearnScreen.tsx";

export const routes = [{ path: "/learn", component: LearnScreen, reads: openingReads }];
