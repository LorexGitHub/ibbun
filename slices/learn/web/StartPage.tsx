import type { JlptLevel } from "@ibbun/shared";
import { Button, buttonClass, TableScreen } from "@ibbun/ui";
import type { Batch, Level, State } from "../contract.ts";
import { faceOf } from "./batch-view.ts";
import { CardList } from "./CardList.tsx";
import { SourceChooser } from "./SourceChooser.tsx";

type Props = { state: State; batch: Batch; filter?: JlptLevel; onLevels: (levels: Level[]) => void; onStart: () => void };

const headingOf = (count: number) => (count === 0 ? "No new cards here" : `${count} new ${count === 1 ? "card" : "cards"}`);

export const StartPage = ({ state, batch: { items }, filter, onLevels, onStart }: Props) => (
  <TableScreen
    panel={
      <div className="learn-actions">
        {items.length > 0 ? (
          <Button variant="primary" hotkey="Enter" onClick={onStart}>
            Start
          </Button>
        ) : (
          <a className={buttonClass({ variant: "primary" })} href="/reviews">
            Start Reviews
          </a>
        )}
      </div>
    }
  >
    <section className="learn-start">
      <h1>{headingOf(items.length)}</h1>
      <p>{items.length > 0 ? "Read their sentences first, then take the cards from the mat." : "Nothing new is left at this level. Choose another level, or keep what you learned fresh."}</p>
      <SourceChooser levels={state.activeLevels} filter={filter} onChange={onLevels} />
      {items.length > 0 && <CardList label="Next up" cards={items.map(faceOf)} />}
    </section>
  </TableScreen>
);
