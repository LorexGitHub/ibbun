import { Button, Loading, pillClass, Screen } from "@ibbun/ui";
import { JLPT_LEVELS } from "@ibbun/shared";
import type { PlacementExample, PlacementItem, PlacementList } from "../contract.ts";
import "./placement.css";

export type PlacementViewProps = {
  level: PlacementList["level"];
  list: PlacementList | null;
  ticked: ReadonlySet<string>;
  message: string | null;
  saving?: boolean;
  onLevel?: (level: PlacementList["level"]) => void;
  onToggle: (id: string) => void;
  onAll: () => void;
  onSubmit: () => void;
};

const Sentence = ({ example }: { example: PlacementExample }) => {
  const { text, target } = example;
  return (
    <span lang="ja" className="placement-example">
      {text.slice(0, target.start)}
      <u>{text.slice(target.start, target.end)}</u>
      {text.slice(target.end)}
    </span>
  );
};

const Row = ({ item, ticked, onToggle }: { item: PlacementItem; ticked: boolean; onToggle: (id: string) => void }) => (
  <li>
    <button type="button" className="placement-row" aria-pressed={item.known || ticked} disabled={item.known} data-known={item.known} onClick={() => onToggle(item.id)}>
      <span className="placement-tick" aria-hidden="true">{item.known || ticked ? "✓" : ""}</span>
      <span lang="ja" className="placement-pattern">{item.pattern}</span>
      <span className="placement-meaning">{item.meaning}</span>
      {item.example && <Sentence example={item.example} />}
    </button>
  </li>
);

const Tray = ({ items, ticked }: { items: PlacementItem[]; ticked: ReadonlySet<string> }) => (
  <p className="placement-tray" aria-label="Ticked">
    {ticked.size === 0 ? "Nothing ticked yet" : items.filter((item) => ticked.has(item.id)).map((item) => item.pattern).join(" · ")}
  </p>
);

const Ledger = ({ level, list, ticked, onToggle }: Pick<PlacementViewProps, "level" | "list" | "ticked" | "onToggle">) => {
  if (list === null) return <Loading>Loading {level}…</Loading>;
  if (list.items.length === 0) return <p>No {level} Grammar Points yet.</p>;
  return (
    <ul className="placement-ledger tide-scroll" aria-label={`${level} Grammar Points`}>
      {list.items.map((item) => <Row key={item.id} item={item} ticked={ticked.has(item.id)} onToggle={onToggle} />)}
    </ul>
  );
};

const Bed = ({ items, ticked, saving, onSubmit }: { items: PlacementItem[]; ticked: ReadonlySet<string>; saving?: boolean; onSubmit: () => void }) => (
  <div className="placement-bed">
    <Tray items={items} ticked={ticked} />
    <Button variant="primary" big hotkey="Enter" disabled={ticked.size === 0 || saving} aria-busy={saving} onClick={onSubmit}>
      {saving ? "Saving…" : "Mark as Known"}
    </Button>
  </div>
);

export const PlacementView = ({ level, list, ticked, message, saving, onLevel, onToggle, onAll, onSubmit }: PlacementViewProps) => {
  const items = list ? list.items : [];
  const open = items.filter((item) => !item.known);
  const all = open.length > 0 && open.every((item) => ticked.has(item.id));
  const bulk = (
    <Button aria-pressed={all} disabled={open.length === 0} onClick={onAll}>
      I know all of these
    </Button>
  );
  const sky = (
    <section aria-labelledby="placement-title" className="placement">
      <h1 id="placement-title">Placement</h1>
      <p>Tick the Grammar Points you already know. They become Known and still come back for review.</p>
      {onLevel && (
        <div role="group" aria-label="JLPT Level" className="placement-tabs">
          {JLPT_LEVELS.map((l) => (
            <button key={l} type="button" className={pillClass(l === level)} aria-pressed={l === level} onClick={() => onLevel(l)}>
              {l}
            </button>
          ))}
        </div>
      )}
      <Ledger level={level} list={list} ticked={ticked} onToggle={onToggle} />
      {message && <p role="status">{message}</p>}
    </section>
  );
  return (
    <Screen
      water={{ low: 0.24, high: 0.36, at: open.length ? ticked.size / open.length : 0 }}
      sky={sky}
      surface={<span className="placement-count">{ticked.size}</span>}
      seabed={<Bed items={items} ticked={ticked} saving={saving} onSubmit={onSubmit} />}
      secondary={bulk}
    />
  );
};
