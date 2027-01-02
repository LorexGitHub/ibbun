import { useState } from "react";
import { Button, ReadingSheet, SessionTitle, SheetPanel, SheetScreen, useLeaveBy, useUpright } from "@ibbun/ui";
import { BATCH_TEXT_WAIT_MS, type StoryCard, type TextView } from "../contract.ts";
import type { LearnApi } from "./learn-client.ts";
import { Answer, AtRest, type Shown } from "./StoryAside.tsx";
import { StoryLines, StorySteps, type Tap } from "./StorySheet.tsx";
import { useBatchText, type Waited } from "./use-batch-text.ts";
import { t } from "./words.ts";

const POLL_MS = 1_000;
const WRITING = "Writing your story";
const allStories = () => ({ to: "/reading", label: t("All stories") });

const titleOf = (text: TextView | null) => text?.title ?? t(WRITING);

const isBeingWritten = ({ status }: Waited) => status === "writing" || status === "checking";

const useAnswer = (api: LearnApi, cards: StoryCard[]) => {
  const [shown, setShown] = useState<Shown | null>(null);
  const [touched, setTouched] = useState(false);
  const tap = (what: Tap) => {
    setTouched(true);
    if (what.kind === "translation") return setShown(what);
    if (what.kind === "word") return void api.lookUp(what.wordId).then((lookup) => setShown({ kind: "word", lookup }), () => setShown({ kind: "failed" }));
    const card = cards.find(({ studyItemId }) => studyItemId === what.id);
    if (card) setShown({ kind: "card", card });
  };
  return { shown, touched, tap, back: () => setShown(null) };
};

const Title = ({ text }: { text: TextView | null }) => (
  <SessionTitle>
    <h1 lang={text ? "ja" : undefined}>{titleOf(text)}</h1>
  </SessionTitle>
);

type Props = { api: LearnApi; cards: StoryCard[]; onDone: () => void; waitMs?: number; pollMs?: number };

export const ReadingStep = ({ api, cards, onDone, waitMs = BATCH_TEXT_WAIT_MS, pollMs = POLL_MS }: Props) => {
  const waited = useBatchText(api, cards.map((card) => card.studyItemId), waitMs, pollMs);
  const text = waited.status === "ready" ? waited.text : null;
  const furigana = useState(true);
  const upright = useUpright();
  const { shown, touched, tap, back } = useAnswer(api, cards);
  useLeaveBy(isBeingWritten(waited) ? null : allStories());
  const finish = () => (waited.status === "ready" ? void api.markRead(waited.textId).then(onDone, onDone) : onDone());
  return (
    <>
      <Title text={text} />
      <SheetScreen
        sheet={
          <ReadingSheet label={titleOf(text)} upright={upright[0]}>
            {text ? <StoryLines text={text} furigana={furigana[0]} onTap={tap} /> : <StorySteps status={waited.status} />}
          </ReadingSheet>
        }
        panel={
          <SheetPanel
            done={
              !isBeingWritten(waited) && (
                <Button variant="primary" onClick={finish}>
                  {t("Done")}
                </Button>
              )
            }
          >
            {shown ? <Answer shown={shown} onBack={back} /> : <AtRest cards={cards} text={text} inking={!touched} furigana={furigana} upright={upright} />}
          </SheetPanel>
        }
      />
    </>
  );
};
