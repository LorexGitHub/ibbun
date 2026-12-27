import type { CSSProperties } from "react";
import { Link } from "react-router";
import { Button, buttonClass, GrabCard } from "@ibbun/ui";
import type { StudyItemId } from "@ibbun/shared";

export type Outcome = { id: StudyItemId; pattern: string; passed: boolean };

const FAN = 5;

const Fan = ({ outcomes }: { outcomes: Outcome[] }) => {
  const cards = [...outcomes.filter((o) => !o.passed), ...outcomes.filter((o) => o.passed)].slice(0, FAN);
  return (
    <ul className="cram-fan" aria-label="Cards of this practice" style={{ "--cards": cards.length } as CSSProperties}>
      {cards.map(({ pattern }, place) => (
        <li key={place} style={{ "--place": place, "--from-middle": place - (cards.length - 1) / 2 } as CSSProperties}>
          <GrabCard pattern={pattern} />
        </li>
      ))}
    </ul>
  );
};

const Practised = ({ outcomes }: { outcomes: Outcome[] }) => (
  <>
    <h2>Practice over</h2>
    <p>
      {outcomes.filter((o) => o.passed).length} of {outcomes.length} right first time. Your schedule stays as it was.
    </p>
    <Fan outcomes={outcomes} />
  </>
);

const NothingAsked = () => (
  <>
    <span className="grab-back cram-back" aria-hidden="true" />
    <h2>Nothing to practise</h2>
  </>
);

export const PracticeEnd = ({ outcomes, skipped, onMore }: { outcomes: Outcome[]; skipped: string[]; onMore: () => void }) => (
  <div className="mat-screen cram-over">
    {outcomes.length > 0 ? <Practised outcomes={outcomes} /> : <NothingAsked />}
    {skipped.length > 0 && <p className="cram-skipped">No Sentence to practise yet for {skipped.join(", ")}.</p>}
    <nav aria-label="Where next" className="cram-ways">
      <Button variant="primary" hotkey="Enter" onClick={onMore}>
        {outcomes.length > 0 ? "Choose more" : "Choose others"}
      </Button>
      <Link className={buttonClass()} to="/">
        Back to Today
      </Link>
    </nav>
  </div>
);
