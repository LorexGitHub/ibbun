import { StudyItemId } from "@ibbun/shared";
import { z } from "zod";

const Choice = z.strictObject({ id: StudyItemId, pattern: z.string().min(1).max(200).nullable() });
export type Choice = z.infer<typeof Choice>;

const Handed = z.strictObject({ items: z.array(Choice).min(1).max(10_000) });

const LinkedItems = z.array(StudyItemId).min(1).max(100);

export type Linked = { items: Choice[]; error: string | null };

export const hand = (items: Choice[]): z.infer<typeof Handed> => ({ items });

export const handedIn = (state: unknown): Choice[] => {
  const handed = Handed.safeParse(state);
  return handed.success ? handed.data.items : [];
};

export const askedFor = (search: string): Linked => {
  const given = new URLSearchParams(search).getAll("items");
  if (given.length === 0) return { items: [], error: null };
  const ids = LinkedItems.safeParse(given.length === 1 ? given[0]!.split(",") : []);
  if (!ids.success) return { items: [], error: "This link does not name cards we can practise. Choose them here instead." };
  return { items: ids.data.map((id) => ({ id, pattern: null })), error: null };
};
