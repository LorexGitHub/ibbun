import { GrabCard } from "@ibbun/ui";
import type { Face } from "./batch-view.ts";

export const CardList = ({ label, cards }: { label: string; cards: (Face & { note?: string })[] }) => (
  <ul aria-label={label} className="card-list">
    {cards.map(({ id, pattern, note }) => (
      <li key={id}>
        <GrabCard pattern={pattern} />
        {note && <small>{note}</small>}
      </li>
    ))}
  </ul>
);
