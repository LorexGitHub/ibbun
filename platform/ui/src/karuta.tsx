import type { CSSProperties, ReactNode } from "react";
import { columnsOf, patternOf } from "./pattern.ts";

export const GrabCard = ({ title }: { title: string }) => {
  const columns = columnsOf(patternOf(title));
  return (
    <span className="grab-card" lang="ja" style={{ "--columns": columns.length, "--rows": columns[0]!.length } as CSSProperties}>
      {columns.map((column, i) => (
        <span key={i}>{column}</span>
      ))}
    </span>
  );
};

export const Gap = () => <span className="gap" role="img" aria-label="blank" />;

export const Filled = ({ verdict, children }: { verdict?: "right" | "miss"; children: ReactNode }) => (
  <strong className="filled" data-verdict={verdict}>
    {children}
  </strong>
);

export const ReadingCard = ({ translation, children }: { translation?: string; children: ReactNode }) => (
  <article className="reading-card">
    <p className="reading-ja" lang="ja">
      {children}
    </p>
    {translation && <p className="reading-en">{translation}</p>}
  </article>
);

export type RailPlace = { href: string; ja: string; name: string; count?: number; current?: boolean };

export const Rail = ({ places }: { places: readonly RailPlace[] }) => (
  <nav className="rail" aria-label="Main">
    {places.map(({ href, ja, name, count = 0, current }) => (
      <a key={href} href={href} aria-label={count ? `${name}, ${count} waiting` : name} aria-current={current ? "page" : undefined}>
        <span lang="ja">{ja}</span>
        <small>{name}</small>
        {count > 0 && <b>{count}</b>}
      </a>
    ))}
  </nav>
);
