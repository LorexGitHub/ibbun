import type { CSSProperties, ReactNode } from "react";
import { Button, GrabCard, Switch } from "@ibbun/ui";
import type { LookupView, StoryCard, TextView } from "../contract.ts";
import { t } from "./words.ts";

export type Shown = { kind: "word"; lookup: LookupView } | { kind: "card"; card: StoryCard } | { kind: "translation"; translation: string } | { kind: "failed" };

const Word = ({ lookup }: { lookup: LookupView }) => (
  <>
    <strong lang="ja">{lookup.label}</strong>
    {lookup.reading && <span lang="ja">{lookup.reading}</span>}
    <p>{lookup.meanings.join("; ")}</p>
  </>
);

const Card = ({ card }: { card: StoryCard }) => (
  <>
    <div className="sheet-cards">
      <span>
        <GrabCard pattern={card.pattern} />
      </span>
    </div>
    <strong>{card.meaning}</strong>
    <p lang="ja">{card.formation.join(" / ")}</p>
  </>
);

const answerOf = (shown: Shown): { label: string; body: ReactNode } => {
  if (shown.kind === "word") return { label: t("Lookup"), body: <Word lookup={shown.lookup} /> };
  if (shown.kind === "card") return { label: t("Card"), body: <Card card={shown.card} /> };
  if (shown.kind === "translation") return { label: t("Translation"), body: <p>{shown.translation}</p> };
  return { label: t("Lookup"), body: <p>{t("This did not load. Tap it again.")}</p> };
};

export const Answer = ({ shown, onBack }: { shown: Shown; onBack: () => void }) => {
  const { label, body } = answerOf(shown);
  return (
    <>
      <div role="status" aria-label={label} className="story-answer">
        {body}
      </div>
      <Button onClick={onBack}>{t("Back to the cards")}</Button>
    </>
  );
};

const lineOf = (text: TextView | null, id: StoryCard["studyItemId"]) => text?.sentences.findIndex(({ runs }) => runs.some((run) => run.card === id)) ?? -1;

const Cards = ({ cards, text, inking }: { cards: StoryCard[]; text: TextView | null; inking: boolean }) => (
  <>
    <h2>{t("Cards in this story")}</h2>
    <ul aria-label={t("Cards in this story")} className="sheet-cards story-cards">
      {cards.map(({ studyItemId, pattern }) => {
        const line = inking ? lineOf(text, studyItemId) : -1;
        return (
          <li key={studyItemId} data-inked={line >= 0 || undefined} style={{ "--line": line } as CSSProperties}>
            <GrabCard pattern={pattern} />
          </li>
        );
      })}
    </ul>
  </>
);

type Flip = readonly [on: boolean, set: (on: boolean) => void];

export const AtRest = ({ cards, text, inking, furigana, upright }: { cards: StoryCard[]; text: TextView | null; inking: boolean; furigana: Flip; upright: Flip }) => (
  <>
    <Cards cards={cards} text={text} inking={inking} />
    {text && (
      <div role="group" aria-label={t("Reader")} className="sheet-switches">
        <Switch label={t("Furigana")} on={furigana[0]} onFlip={furigana[1]} />
        <Switch label={t("Set upright")} on={upright[0]} onFlip={upright[1]} />
      </div>
    )}
  </>
);
