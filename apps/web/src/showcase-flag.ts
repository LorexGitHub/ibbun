export const parseShowcase = (raw: string): boolean => {
  if (raw === "1") return true;
  if (raw === "0") return false;
  throw new Error(`SHOWCASE must be "0" or "1", got ${JSON.stringify(raw)}`);
};
