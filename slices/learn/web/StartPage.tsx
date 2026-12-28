import type { CSSProperties } from "react";
import type { JlptLevel } from "@ibbun/shared";
import { Button, buttonClass, TableScreen } from "@ibbun/ui";
import type { Batch, Level, State } from "../contract.ts";
import { SourceChooser } from "./SourceChooser.tsx";

type Props = { state: State; batch: Batch; filter?: JlptLevel; onLevels: (levels: Level[]) => void; onStart: () => void };

const headingOf = (count: number) => (count === 0 ? "No new cards here" : `${count} new ${count === 1 ? "card" : "cards"}`);

const Fan = ({ count }: { count: number }) => (
  <div className="learn-fan" aria-hidden="true" style={{ "--cards": count } as CSSProperties}>
    {Array.from({ length: count }, (_, place) => (
      <span key={place} style={{ "--place": place, "--from-middle": place - (count - 1) / 2 } as CSSProperties}>
        <span className="grab-back" />
      </span>
    ))}
  </div>
);

export const StartPage = ({ state, batch: { items }, filter, onLevels, onStart }: Props) => (
  <TableScreen>
    <section className="learn-start">
      <h1>{headingOf(items.length)}</h1>
      <p>{items.length > 0 ? "Read their sentences first, then take the cards from the mat." : "Nothing new is left at this level. Choose another level, or keep what you learned fresh."}</p>
      <SourceChooser levels={state.activeLevels} filter={filter} onChange={onLevels} />
      {items.length > 0 ? (
        <>
          <Fan count={items.length} />
          <Button variant="primary" hotkey="Enter" onClick={onStart}>
            Start
          </Button>
        </>
      ) : (
        <a className={buttonClass({ variant: "primary" })} href="/reviews">
          Start Reviews
        </a>
      )}
    </section>
  </TableScreen>
);
