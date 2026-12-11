import type { Water } from "@ibbun/ui";

/** The top of the gauge: this many Grammar Point Reviews due fills the sea (ADR 0024, #326). More don't raise it further. */
export const GAUGE_MAX = 30;

/** Where the sea sits for `due` Grammar Point Reviews, on Today and on a level's page alike. Nothing due rests at low tide; the number shown stays the real count. */
export const waterFor = (due: number): Water => ({ low: 0.36, high: 0.66, at: Math.min(due, GAUGE_MAX) / GAUGE_MAX });
