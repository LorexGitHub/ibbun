import { useState } from "react";
import { Button, Furigana, Mat, MatScreen, ReadingSheet, SheetScreen, Switch, TextButton, useUpright } from "@ibbun/ui";
import { BATCH_TEXT_WAIT_MS, type LookupView, type Run, type SentenceView, type TextView } from "../contract.ts";
import type { Face } from "./batch-view.ts";
import type { LearnApi } from "./learn-client.ts";
import { useBatchText, type Waited } from "./use-batch-text.ts";

const POLL_MS = 1_000;
const MAT_PLACES = 8;
// why: a word joiner, so the mark never starts a column away from its Sentence
const JOINED = "\u2060";

type WordId = NonNullable<Run["wordId"]>;
type Shown = { kind: "word"; lookup: LookupView } | { kind: "translation"; translation: string } | null;

const RunView = ({ run, furigana, onTap }: { run: Run; furigana: boolean; onTap: (wordId: WordId) => void }) => {
  const text = <Furigana segments={[{ text: run.text, ...(run.reading && { reading: run.reading }) }]} readings={furigana} />;
  if (!run.wordId) return text;
  const wordId = run.wordId;
  return (
    <TextButton data-highlight={run.highlight === null ? "none" : run.highlight} onPress={() => onTap(wordId)}>
      {text}
    </TextButton>
  );
};

type RowProps = { sentence: SentenceView; furigana: boolean; onTap: (wordId: WordId) => void; onTranslate: (translation: string) => void };

const SentenceRow = ({ sentence: { runs, translation }, furigana, onTap, onTranslate }: RowProps) => (
  <li>
    {runs.map((run, i) => (
      <RunView key={i} run={run} furigana={furigana} onTap={onTap} />
    ))}
    {translation !== null && (
      <TextButton className="story-translate" aria-label="Show translation" onPress={() => onTranslate(translation)}>
        {JOINED}訳
      </TextButton>
    )}
  </li>
);

const Lookup = ({ lookup }: { lookup: LookupView }) => (
  <aside role="status" aria-label="Lookup" className="story-lookup">
    <strong lang="ja">{lookup.label}</strong>
    {lookup.reading && <span lang="ja"> {lookup.reading}</span>}
    <p>{lookup.meanings.join("; ")}</p>
  </aside>
);

const Answer = ({ shown }: { shown: Shown }) => {
  if (shown === null) return <p>Tap a Word for its meaning, or 訳 for the whole Sentence.</p>;
  if (shown.kind === "word") return <Lookup lookup={shown.lookup} />;
  return (
    <p role="status" aria-label="Translation">
      {shown.translation}
    </p>
  );
};

const Story = ({ api, text, onRead, onSkip }: { api: LearnApi; text: TextView; onRead: () => void; onSkip: () => void }) => {
  const [shown, setShown] = useState<Shown>(null);
  const [furigana, setFurigana] = useState(true);
  const [upright, setUpright] = useUpright();
  return (
    <SheetScreen
      sheet={
        <ReadingSheet label={text.title} upright={upright} onEnd={() => undefined}>
          <h1 className="story-title" lang="ja">
            {text.title}
          </h1>
          <ol className="story-text" lang="ja">
            {text.sentences.map((s) => (
              <SentenceRow
                key={s.id}
                sentence={s}
                furigana={furigana}
                onTap={(id) => void api.lookUp(id).then((lookup) => setShown({ kind: "word", lookup }))}
                onTranslate={(translation) => setShown({ kind: "translation", translation })}
              />
            ))}
          </ol>
          <p className="story-title" lang="ja">
            おわり
          </p>
        </ReadingSheet>
      }
      panel={
        <div className="story-panel">
          <div role="group" aria-label="Reader">
            <Switch label="Furigana" on={furigana} onFlip={setFurigana} />
            <Switch label="Upright" on={upright} onFlip={setUpright} />
          </div>
          <div className="story-answer">
            <Answer shown={shown} />
          </div>
          <div className="learn-actions">
            <Button onClick={onSkip}>Skip reading</Button>
            <Button variant="primary" onClick={onRead}>
              Done
            </Button>
          </div>
        </div>
      }
    />
  );
};

const STEPS = [
  { status: "writing", label: "Writing it with your new cards" },
  { status: "checking", label: "Checking it" },
] as const;

const Steps = ({ status }: { status: Waited["status"] }) => (
  <ol className="writing-steps">
    {STEPS.map((step) => (
      <li key={step.status} aria-current={step.status === status ? "step" : undefined}>
        {step.label}
      </li>
    ))}
  </ol>
);

const Late = () => (
  <p role="status">
    It is taking longer than usual. It waits for you on Today and in <a href="/reading">Reading</a>.
  </p>
);

const Writing = ({ status, cards, onSkip }: { status: Waited["status"]; cards: Face[]; onSkip: () => void }) => {
  const late = status === "late";
  return (
    <MatScreen
      sentence={
        <section className="writing">
          <h1>Your story is being written</h1>
          {late ? <Late /> : <Steps status={status} />}
        </section>
      }
      mat={<Mat cards={cards.slice(0, MAT_PLACES)} />}
      panel={
        <div className="learn-actions">
          <Button variant={late ? "primary" : "secondary"} onClick={onSkip}>
            {late ? "Go on" : "Skip reading"}
          </Button>
        </div>
      }
    />
  );
};

type Props = { api: LearnApi; cards: Face[]; onDone: () => void; waitMs?: number; pollMs?: number };

export const ReadingStep = ({ api, cards, onDone, waitMs = BATCH_TEXT_WAIT_MS, pollMs = POLL_MS }: Props) => {
  const waited = useBatchText(api, cards.map((card) => card.id), waitMs, pollMs);
  if (waited.status !== "ready") return <Writing status={waited.status} cards={cards} onSkip={onDone} />;
  return <Story api={api} text={waited.text} onSkip={onDone} onRead={() => void api.markRead(waited.textId).then(onDone, () => onDone())} />;
};
