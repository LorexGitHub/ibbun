import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Attribution, GrabCard, Switch } from "@ibbun/ui";
import type { CardFace, GrammarMark, LookupView, TextView } from "../contract.ts";
import { ConfidenceMark } from "./ConfidenceMark.tsx";
import { episodeNote } from "./EpisodeList.tsx";
import { RunText } from "./RunText.tsx";
import { wordsOf, type StoryRun, type WordRun } from "./pieces.ts";
import { useEscape, type Looked, type Marks, type Open, type Verdict } from "./use-reader.ts";
import { t } from "./words.ts";

const VERDICTS = [
  { verdict: "understood", glyph: "✓", label: "Understood" },
  { verdict: "not_understood", glyph: "✗", label: "Not understood" },
] as const satisfies readonly { verdict: Verdict; glyph: string; label: string }[];

const Verdicts = ({ hit, marks }: { hit: GrammarMark; marks: Marks }) => {
  const [failed, setFailed] = useState(false);
  const { mark, verdictOf } = marks;
  if (!mark) return null;
  const save = (verdict: Verdict) => {
    setFailed(false);
    mark(hit, verdict).catch(() => setFailed(true));
  };
  return (
    <div className="reader-verdicts" role="group" aria-label={t("Did you understand it here?")}>
      <p aria-hidden>{t("Did you understand it here?")}</p>
      {VERDICTS.map(({ verdict, glyph, label }) => (
        <button key={verdict} type="button" className="panel-button" data-verdict={verdict} aria-pressed={verdictOf(hit) === verdict} onClick={() => save(verdict)}>
          <span aria-hidden>{glyph}</span> {t(label)}
        </button>
      ))}
      {failed && <p role="alert">{t("That could not be saved.")}</p>}
    </div>
  );
};

type Lookup<K extends LookupView["kind"]> = Extract<LookupView, { kind: K }>;

const Looking = <K extends LookupView["kind"]>({ looked, kind, children }: { looked: Looked; kind: K; children: (lookup: Lookup<K>) => ReactNode }) => {
  if (looked.state === "loading") return <p>…</p>;
  if (looked.state === "failed") return <p role="alert">{t("This did not load. Tap it again.")}</p>;
  const isKind = (lookup: LookupView): lookup is Lookup<K> => lookup.kind === kind;
  return isKind(looked.lookup) ? children(looked.lookup) : null;
};

const GrammarCard = ({ hit, face, looked, marks }: { hit: GrammarMark; face: CardFace | undefined; looked: Looked; marks: Marks }) => (
  <>
    <div className="reader-found">
      <div className="reader-face">{face && <GrabCard pattern={face.pattern} />}</div>
      <div>
        <Looking looked={looked} kind="grammar_point">
          {({ meaning, formation }) => (
            <>
              <strong>{meaning}</strong>
              {formation.length > 0 && <p lang="ja">{formation.join(" / ")}</p>}
            </>
          )}
        </Looking>
      </div>
    </div>
    <Verdicts key={`${hit.id} ${hit.occurrence}`} hit={hit} marks={marks} />
    <Looking looked={looked} kind="grammar_point">
      {({ id, met }) => (
        <div className="reader-links">
          <Link to={`/browse/items/${id}`}>
            {t("Open Grammar Point")}
          </Link>
          {!met && (
            <Link to={`/learn?now=${encodeURIComponent(id)}`}>
              {t("Learn now")}
            </Link>
          )}
        </div>
      )}
    </Looking>
  </>
);

const WordCard = ({ looked }: { looked: Looked }) => (
  <Looking looked={looked} kind="word">
    {({ label, reading, level, meanings }) => (
      <div className="reader-word">
        <strong lang="ja">{label}</strong>
        {reading && <span lang="ja">{reading}</span>}
        <small>{level === null ? t("No level") : level}</small>
        <p>{meanings.join("; ")}</p>
      </div>
    )}
  </Looking>
);

const StoryCard = ({ run: { text, story } }: { run: StoryRun }) => (
  <div className="reader-word">
    <strong lang="ja">{text}</strong>
    <span lang="ja">{story.reading}</span>
    <p>{story.meaning === null ? t("name") : story.meaning}</p>
  </div>
);

const Back = ({ onBack }: { onBack: () => void }) => (
  <button type="button" className="reader-back" onClick={onBack}>
    {t("Back to the cards")}
  </button>
);

const Cards = ({ title, cards, onCard }: { title: string; cards: CardFace[]; onCard: (id: CardFace["id"]) => void }) => {
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby="reader-cards">
      <h2 id="reader-cards">{title}</h2>
      <div className="sheet-cards">
        {cards.map(({ id, pattern }) => (
          <button key={id} type="button" aria-label={pattern} onClick={() => onCard(id)}>
            <GrabCard pattern={pattern} />
          </button>
        ))}
      </div>
    </section>
  );
};

const Words = ({ words, furigana, onWord, onBack }: { words: WordRun[]; furigana: boolean; onWord: (run: WordRun) => void; onBack: () => void }) => {
  useEscape(true, onBack);
  return (
    <>
      <section className="reader-words" aria-label={t("Words")}>
        {words.length === 0 && <p>{t("This text has no Words to look up.")}</p>}
        <ul>
          {words.map((run) => (
            <li key={run.wordId}>
              <button type="button" className="panel-button" onClick={() => onWord(run)}>
                <RunText run={run} furigana={furigana} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <Back onBack={onBack} />
    </>
  );
};

const About = ({ text: { episode, confidence, credits } }: { text: TextView }) => (
  <div className="reader-about">
    {episode && <span>{episodeNote({ episode: episode.number, level: episode.level })}</span>}
    {confidence && <ConfidenceMark confidence={confidence} />}
    <Attribution credits={credits} />
  </div>
);

type Flip = readonly [on: boolean, set: (on: boolean) => void];

type PanelProps = {
  text: TextView;
  open: Open | null;
  looked: Looked;
  marks: Marks;
  cards: CardFace[];
  furigana: Flip;
  upright: Flip;
  onCard: (id: CardFace["id"]) => void;
  onWord: (run: WordRun) => void;
  onClose: () => void;
};

const AtRest = ({ text, cards, furigana, upright, onCard, onWord }: PanelProps) => {
  const [listing, setListing] = useState(false);
  if (listing) return <Words words={wordsOf(text)} furigana={furigana[0]} onWord={onWord} onBack={() => setListing(false)} />;
  return (
    <>
      <Cards title={text.episode ? t("Cards in this story") : t("Cards in this text")} cards={cards} onCard={onCard} />
      <div role="group" aria-label={t("Reader")} className="sheet-switches">
        <Switch label={t("Furigana")} on={furigana[0]} onFlip={furigana[1]} />
        <Switch label={t("Set upright")} on={upright[0]} onFlip={upright[1]} />
      </div>
      <button type="button" className="reader-back" onClick={() => setListing(true)}>
        {t("Words in this text")}
      </button>
      <About text={text} />
    </>
  );
};

const Opened = ({ open, cards, looked, marks, onClose }: PanelProps & { open: Open }) => (
  <>
    {open.kind === "grammar_point" ? (
      <section aria-label={t("Grammar Point")} className="reader-card">
        <GrammarCard hit={open.hit} face={cards.find((card) => card.id === open.hit.id)} looked={looked} marks={marks} />
      </section>
    ) : (
      <section aria-label={t("Word")}>{open.kind === "story" ? <StoryCard run={open.run} /> : <WordCard looked={looked} />}</section>
    )}
    <Back onBack={onClose} />
  </>
);

export const ReaderPanel = (props: PanelProps) => (
  <div className="reader-panel" aria-live="polite">
    {props.open ? <Opened {...props} open={props.open} /> : <AtRest {...props} />}
  </div>
);
