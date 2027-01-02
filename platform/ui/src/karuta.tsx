import type { ComponentProps, CSSProperties, ElementType, ReactNode } from "react";
import { columnsOf } from "./columns.ts";
import { useFit } from "./fit.ts";
import { t } from "./words.ts";

export const GrabCard = ({ pattern }: { pattern: string }) => {
  const columns = columnsOf(pattern);
  return (
    <span className="grab-card" lang="ja" style={{ "--columns": columns.length, "--rows": columns[0]!.length } as CSSProperties}>
      {columns.map((column, i) => (
        <span key={i}>{column}</span>
      ))}
    </span>
  );
};

export const Gap = () => <span className="gap" role="img" aria-label={t("blank")} />;

export const Filled = ({ verdict, children }: { verdict?: "right" | "miss"; children: ReactNode }) => (
  <strong className="filled" data-verdict={verdict}>
    {children}
  </strong>
);

export const ReadingCard = ({ translation, children }: { translation?: ReactNode; children: ReactNode }) => {
  const sentence = useFit<HTMLParagraphElement>();
  return (
    <article className="reading-card">
      <p ref={sentence} className="reading-ja" lang="ja">
        {children}
      </p>
      {translation && <div className="reading-en">{translation}</div>}
    </article>
  );
};

export type RailPlace = { href: string; ja: string; name: string; count?: number; current?: boolean };

type RailLink = ElementType<ComponentProps<"a"> & { href: string }>;

export const Rail = ({ places, link: To = "a", foot }: { places: readonly RailPlace[]; link?: RailLink; foot?: ReactNode }) => (
  <nav className="rail" aria-label={t("Main")}>
    {places.map(({ href, ja, name, count = 0, current }) => (
      <To key={href} href={href} aria-label={count ? t("{name}, {count} waiting", { name, count }) : name} aria-current={current ? "page" : undefined}>
        <span lang="ja">{ja}</span>
        {name !== ja && <small>{name}</small>}
        {count > 0 && <b>{count}</b>}
      </To>
    ))}
    {foot}
  </nav>
);
