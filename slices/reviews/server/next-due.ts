import type { ItemProgress } from "@ibbun/progress";

export const nextDueOf = (items: ItemProgress[], at: Date): string | null => {
  const later = items.flatMap((p) => (p.due && p.due > at ? [p.due.getTime()] : []));
  return later.length ? new Date(Math.min(...later)).toISOString() : null;
};
