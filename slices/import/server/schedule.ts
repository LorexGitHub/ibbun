const firstMondayOf = (year: number, month: number): Date => {
  const first = new Date(Date.UTC(year, month, 1));
  return new Date(Date.UTC(year, month, 1 + ((8 - first.getUTCDay()) % 7)));
};

export const latestFirstMonday = (now: Date): Date => {
  const thisMonth = firstMondayOf(now.getUTCFullYear(), now.getUTCMonth());
  return thisMonth <= now ? thisMonth : firstMondayOf(now.getUTCFullYear(), now.getUTCMonth() - 1);
};

export const monthlyRefreshDue = (now: Date, liveSince: Date | null): boolean => liveSince === null || liveSince < latestFirstMonday(now);

export const STALE_AFTER_DAYS = 31;

const DAY_MS = 24 * 60 * 60 * 1000;

export const ageInDays = (since: Date, now: Date): number => Math.floor((now.getTime() - since.getTime()) / DAY_MS);

export const isStale = (appliedAt: Date, now: Date): boolean => now.getTime() - appliedAt.getTime() > STALE_AFTER_DAYS * DAY_MS;
