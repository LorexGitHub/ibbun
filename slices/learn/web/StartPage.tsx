import type { JlptLevel } from "@ibbun/shared";
import { Button, buttonClass } from "@ibbun/ui";
import type { Batch, Level, State } from "../contract.ts";
import { faceOf } from "./batch-view.ts";
import { SourceChooser } from "./SourceChooser.tsx";

type Props = { state: State; batch: Batch; filter?: JlptLevel; onLevels: (levels: Level[]) => void; onStart: () => void };

/** Where a batch starts: what Learn draws from, the Grammar Points that come next, and one button. */
export const StartPage = ({ state, batch, filter, onLevels, onStart }: Props) => (
  <section className="learn-start">
    <h1>Learn</h1>
    <SourceChooser levels={state.activeLevels} filter={filter} onChange={onLevels} />
    {batch.items[0] ? (
      <>
        <ul aria-label="Next up" className="face-list">
          {batch.items.map(faceOf).map((face) => (
            <li key={face.id} className="face">
              <strong className="jp" lang="ja">
                {face.title}
              </strong>
            </li>
          ))}
        </ul>
        <Button variant="primary" big hotkey="Enter" onClick={onStart}>
          Start
        </Button>
      </>
    ) : (
      <>
        <p className="learn-empty">Nothing new is left at this level. Choose another level above, or keep what you learned fresh.</p>
        <a className={buttonClass()} href="/reviews">
          Start Reviews
        </a>
      </>
    )}
  </section>
);
