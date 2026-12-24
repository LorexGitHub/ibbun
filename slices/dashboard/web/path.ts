import type { Mastery } from "../contract.ts";

export const percentKnown = ({ known, total }: Mastery): number => (total === 0 ? 0 : Math.floor((known / total) * 100));
