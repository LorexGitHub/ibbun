import type { JlptLevel } from "@ibbun/shared";
import { Button, buttonClass, Screen } from "@ibbun/ui";
import type { Batch, Level, State } from "../contract.ts";
import { batchWater, faceOf } from "./batch-view.ts";
import { SourceChooser } from "./SourceChooser.tsx";

type Props = { state: State; batch: Batch; filter?: JlptLevel; onLevels: (levels: Level[]) => void; onStart: () => void };

/** Where a batch starts, with the sea at low tide: what Learn draws from in the sky, the Grammar Points that come next and one button in the seabed. */
export const StartPage = ({ state, batch, filter, onLevels, onStart }: Props) => (
  <Screen
    water={batchWater(0)}
    sky={
      <section className="learn-start">
        <h1>Learn</h1>
        <SourceChooser levels={state.activeLevels} filter={filter} onChange={onLevels} />
        {!batch.items[0] && <p className="learn-empty">Nothing new is left at this level. Choose another level above, or keep what you learned fresh.</p>}
      </section>
    }
    seabed={
      batch.items[0] ? (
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
        <a className={buttonClass()} href="/reviews">
          Start Reviews
        </a>
      )
    }
  />
);
