import { openingReads, ReviewsScreen } from "./ReviewsScreen.tsx";

export const routes = [{ path: "/reviews", component: ReviewsScreen, reads: openingReads }];

export const widgets = [{ slot: "home", component: ReviewsScreen, reads: openingReads }];
