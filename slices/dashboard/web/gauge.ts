import type { Water } from "@ibbun/ui";

export const GAUGE_MAX = 30;

export const waterFor = (due: number): Water => ({ low: 0.36, high: 0.66, at: Math.min(due, GAUGE_MAX) / GAUGE_MAX });
