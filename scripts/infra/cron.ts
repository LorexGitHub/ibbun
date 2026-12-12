const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

type Field = { name: string; min: number; max: number; names?: string[]; soloMax?: number };

const FIELDS: Field[] = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, names: MONTHS },
  // why: Unix counts days 0-6 and also accepts 7 as a second Sunday, which means nothing inside a range.
  { name: "day of week", min: 0, max: 6, names: DAYS, soloMax: 7 },
];

const valueOf = (token: string, { min, names }: Field, limit: number): number | undefined => {
  const named = names?.indexOf(token) ?? -1;
  if (named >= 0) return named + (names === MONTHS ? 1 : 0);
  if (!/^\d{1,2}$/.test(token)) return undefined;
  const value = Number(token);
  return value >= min && value <= limit ? value : undefined;
};

const validStep = (step: string | undefined): boolean => step === undefined || /^[1-9]\d?$/.test(step);

const validRange = (range: string, stepped: boolean, field: Field): boolean => {
  if (range === "*") return true;
  const ends = range.split("-");
  if (ends.length > 2) return false;
  if (ends.length === 1) return !stepped && valueOf(ends[0]!, field, field.soloMax ?? field.max) !== undefined;
  const [from, to] = ends.map((end) => valueOf(end, field, field.max));
  return from !== undefined && to !== undefined && from <= to;
};

const validPart = (part: string, field: Field): boolean => {
  const [range, step, ...rest] = part.split("/");
  return rest.length === 0 && validStep(step) && validRange(range!, step !== undefined, field);
};

const dayName = (token: string): string => (/^\d$/.test(token) ? DAYS[Number(token) % 7]! : token);

const dayOfWeek = (field: string): string =>
  field
    .split(",")
    .map((part) => {
      const [range, step] = part.split("/");
      const days = range!.split("-").map(dayName).join("-");
      return step === undefined ? days : `${days}/${step}`;
    })
    .join(",");

export const eventBridgeCron = (cron: string): string => {
  const fields = cron.split(" ");
  if (fields.length !== 5) throw new Error(`not a five-field cron: ${cron}`);
  for (const [i, field] of FIELDS.entries()) {
    if (!fields[i]!.split(",").every((part) => validPart(part, field))) throw new Error(`bad ${field.name} in cron: ${cron}`);
  }
  const [minute, hour, dayOfMonth, month, weekday] = fields as [string, string, string, string, string];
  if (dayOfMonth !== "*" && weekday !== "*") throw new Error(`Scheduler cannot take both a day of month and a day of week: ${cron}`);
  const days = weekday === "*" ? [dayOfMonth, "?"] : ["?", dayOfWeek(weekday)];
  return `cron(${[minute, hour, days[0], month, days[1], "*"].join(" ")})`;
};
