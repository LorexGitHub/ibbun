import { useState } from "react";
import { Button, buttonClass, TableScreen } from "@ibbun/ui";
import { isShowcase, SHOWCASE_NO_TEXTS } from "@ibbun/shared";
import type { Batch } from "../contract.ts";
import type { Face, Tally } from "./batch-view.ts";
import { CardList } from "./CardList.tsx";
import type { LearnApi } from "./learn-client.ts";
import { ReadingStep } from "./ReadingStep.tsx";

// @ts-ignore the root typecheck has no Vite types
const showcase = () => isShowcase(import.meta.env.VITE_SHOWCASE);

type Props = { tally: Tally; onMore: (() => void) | null };

export const TallyScreen = ({ tally, onMore }: Props) => (
  <TableScreen
    panel={
      <div className="learn-actions">
        <a className={buttonClass()} href="/">
          Back to Today
        </a>
        <Button variant="primary" hotkey="Enter" disabled={!onMore} onClick={() => onMore?.()}>
          Keep going
        </Button>
      </div>
    }
  >
    <section className="learn-start">
      <h1>{tally.learned} learned</h1>
      <p>{tally.learned > 0 ? "They come back in Reviews, each in a sentence." : "You marked every card as Known."}</p>
      <CardList label="This batch" cards={tally.items.map((item) => ({ ...item, note: item.known ? "Known" : "Learned" }))} />
      {showcase() && <p role="status">{SHOWCASE_NO_TEXTS}</p>}
    </section>
  </TableScreen>
);

type EndingProps = { tally: Tally; story: Face[] | null; next: Batch | null; api: LearnApi; onMore: (batch: Batch) => void };

export const Ending = ({ tally, story, next, api, onMore }: EndingProps) => {
  const [reading, setReading] = useState(story);
  if (reading) return <ReadingStep api={api} cards={reading} onDone={() => setReading(null)} />;
  return <TallyScreen tally={tally} onMore={next ? () => onMore(next) : null} />;
};
