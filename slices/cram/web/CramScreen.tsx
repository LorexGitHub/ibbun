import { useState } from "react";
import { z } from "zod";
import { StudyItemId } from "@ibbun/shared";
import { STILL, useWater } from "@ibbun/ui";
import { createCramClient, type CramClient } from "./client.ts";
import { Picker } from "./Picker.tsx";
import { Practice, type PracticeItem } from "./Practice.tsx";

const defaultClient = createCramClient();

const LinkedItems = z.array(StudyItemId).min(1).max(100);

export type Linked = { items: PracticeItem[]; error: string | null };

export const askedFor = (search: string): Linked => {
  const given = new URLSearchParams(search).getAll("items");
  if (given.length === 0) return { items: [], error: null };
  const ids = LinkedItems.safeParse(given.length === 1 ? given[0]!.split(",") : []);
  if (!ids.success) return { items: [], error: "This link does not name Study Items we can practise. Choose them here instead." };
  return { items: ids.data.map((id) => ({ id, label: "a Study Item from your Reviews" })), error: null };
};

export const CramScreen = ({ client = defaultClient }: { client?: CramClient }) => {
  useWater(STILL);
  const [linked] = useState(() => askedFor(window.location.search));
  const [items, setItems] = useState<PracticeItem[] | null>(linked.items.length ? linked.items : null);
  if (items) return <Practice items={items} client={client} onDone={() => setItems(null)} />;
  return (
    <>
      {linked.error && <p role="alert">{linked.error}</p>}
      <Picker client={client} onStart={setItems} />
    </>
  );
};
