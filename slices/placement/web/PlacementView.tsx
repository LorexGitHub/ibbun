import { useRef, type RefObject } from "react";
import { Link } from "react-router";
import { glossOf } from "@ibbun/content-graph/pattern";
import { JLPT_LEVELS } from "@ibbun/shared";
import { Button, GrabCard, Loading, TableScreen } from "@ibbun/ui";
import type { PlacementItem, PlacementList } from "../contract.ts";
import { useLanding, type Lifted } from "./motion.ts";
import "./placement.css";
import { message as translated, t } from "./words.ts";

type Level = PlacementList["level"];

export type Shown = { state: "loading" } | { state: "failed"; message: string } | { state: "ready"; items: PlacementItem[] };

export type PlacementViewProps = {
  level: Level;
  shown: Shown;
  chosen: ReadonlySet<string>;
  message: string | null;
  saving: boolean;
  onLevel: (level: Level) => void;
  onToggle: (id: string) => void;
  onAll: () => void;
  onSubmit: () => void;
};

const TRAY = 8;

const Levels = ({ level, onLevel }: Pick<PlacementViewProps, "level" | "onLevel">) => (
  <div role="group" aria-label={t("JLPT Level")} className="placement-levels">
    {JLPT_LEVELS.map((l) => (
      <button key={l} type="button" aria-pressed={l === level} onClick={() => onLevel(l)}>
        {l}
      </button>
    ))}
  </div>
);

const Pick = ({ item, chosen, onPick }: { item: PlacementItem; chosen: boolean; onPick: (lifted: Lifted) => void }) => (
  <li>
    <button type="button" className="pick" aria-pressed={chosen} onClick={(e) => onPick({ id: item.id, box: e.currentTarget.querySelector(".pick-card")!.getBoundingClientRect() })}>
      <span className="pick-card" aria-hidden="true">
        <GrabCard pattern={item.pattern} />
      </span>
      <span lang="ja" className="visually-hidden">{item.label}</span> <small title={item.meaning}>{glossOf(item.meaning)}</small>
    </button>
  </li>
);

const Shelf = ({ level, shown, open, chosen, onPick }: Pick<PlacementViewProps, "level" | "shown" | "chosen"> & { open: PlacementItem[]; onPick: (lifted: Lifted) => void }) => {
  if (shown.state === "loading") return <Loading>{t("Loading {level}…", { level })}</Loading>;
  if (shown.state === "failed") return <p role="alert">{translated(shown.message)}</p>;
  if (shown.items.length === 0) return <p>{t("No {level} cards yet.", { level })}</p>;
  if (open.length === 0) return <p>{t("Every {level} card is already in your box.", { level })}</p>;
  return (
    <ul className="placement-shelf" aria-label={t("{level} cards", { level })}>
      {open.map((item) => (
        <Pick key={item.id} item={item} chosen={chosen.has(item.id)} onPick={onPick} />
      ))}
    </ul>
  );
};

const Mini = ({ item, lifted }: { item: PlacementItem; lifted: RefObject<Lifted | null> }) => {
  const card = useRef<HTMLSpanElement>(null);
  useLanding(card, item.id, lifted);
  return (
    <span ref={card}>
      <GrabCard pattern={item.pattern} />
    </span>
  );
};

type DockProps = Pick<PlacementViewProps, "chosen" | "message" | "saving" | "onSubmit"> & { open: PlacementItem[]; lifted: RefObject<Lifted | null> };

const Dock = ({ open, chosen, message, saving, lifted, onSubmit }: DockProps) => {
  const byId = new Map(open.map((item) => [item.id as string, item]));
  const last = [...chosen].slice(-TRAY).flatMap((id) => byId.get(id) || []);
  return (
    <div className="placement-dock">
      {last.length > 0 && (
        <div className="placement-tray" aria-hidden="true">
          {last.map((item) => (
            <Mini key={item.id} item={item} lifted={lifted} />
          ))}
        </div>
      )}
      <p role="status">{(message && translated(message)) || (chosen.size ? t("{n} chosen", { n: chosen.size }) : t("Nothing chosen yet"))}</p>
      <Button variant="primary" hotkey="Enter" disabled={chosen.size === 0 || saving} aria-busy={saving} onClick={onSubmit}>
        {saving ? t("Saving…") : t("Mark as Known")}
      </Button>
    </div>
  );
};

export const openItems = (shown: Shown) => (shown.state === "ready" ? shown.items.filter((item) => !item.known) : []);

export const PlacementView = ({ level, shown, chosen, message, saving, onLevel, onToggle, onAll, onSubmit }: PlacementViewProps) => {
  const lifted = useRef<Lifted | null>(null);
  const open = openItems(shown);
  const pick = (card: Lifted) => {
    lifted.current = chosen.has(card.id) ? null : card;
    onToggle(card.id);
  };
  return (
    <TableScreen panel={<Dock open={open} chosen={chosen} message={message} saving={saving} lifted={lifted} onSubmit={onSubmit} />}>
      <section aria-labelledby="placement-title" className="placement">
        <header>
          <h1 id="placement-title">{t("Placement")}</h1>
          <Link to="/browse">{t("Back to your cards")}</Link>
        </header>
        <div className="placement-tools">
          <Levels level={level} onLevel={onLevel} />
          {open.length > 0 && (
            <button type="button" className="placement-all" aria-pressed={open.every((item) => chosen.has(item.id))} onClick={onAll}>
              {t("I know all of these")}
            </button>
          )}
        </div>
        <Shelf level={level} shown={shown} open={open} chosen={chosen} onPick={pick} />
      </section>
    </TableScreen>
  );
};
