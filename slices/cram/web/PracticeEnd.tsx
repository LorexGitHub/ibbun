import type { CSSProperties } from "react";
import { Link } from "react-router";
import { Button, buttonClass, GrabCard } from "@ibbun/ui";
import type { StudyItemId } from "@ibbun/shared";
import type { Choice } from "./choice.ts";
import { t } from "./words.ts";

export type Outcome = { id: StudyItemId; pattern: string; passed: boolean };

const FAN = 5;
const NAMED = 3;

const Fan = ({ outcomes }: { outcomes: Outcome[] }) => {
  const cards = [...outcomes.filter((o) => !o.passed), ...outcomes.filter((o) => o.passed)].slice(0, FAN);
  return (
    <ul className="cram-fan" aria-label={t("Cards of this practice")} style={{ "--cards": cards.length } as CSSProperties}>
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
    <h2>{t("Practice over")}</h2>
    <p>
      {t("{right} of {of} right first time.", { right: outcomes.filter((o) => o.passed).length, of: outcomes.length })}
    </p>
    <Fan outcomes={outcomes} />
  </>
);

const skippedCards = (patterns: Choice["pattern"][]) => {
  const named = patterns.filter((pattern) => pattern !== null).slice(0, NAMED);
  const rest = patterns.length - named.length;
  if (named.length === 0) return t(rest === 1 ? "{n} card" : "{n} cards", { n: rest });
  return rest === 0 ? named.join(", ") : t("{named} and {n} more", { named: named.join(", "), n: rest });
};

const NothingAsked = () => (
  <>
    <span className="grab-back cram-back" aria-hidden="true" />
    <h2>{t("Nothing to practise")}</h2>
  </>
);

export const PracticeEnd = ({ outcomes, skipped, onMore }: { outcomes: Outcome[]; skipped: Choice["pattern"][]; onMore: () => void }) => (
  <div className="mat-screen cram-over">
    {outcomes.length > 0 ? <Practised outcomes={outcomes} /> : <NothingAsked />}
    {skipped.length > 0 && <p className="cram-skipped">{t("No Sentence to practise yet for {cards}.", { cards: skippedCards(skipped) })}</p>}
    <nav aria-label={t("Where next")} className="cram-ways">
      <Button variant="primary" hotkey="Enter" onClick={onMore}>
        {outcomes.length > 0 ? t("Choose more") : t("Choose others")}
      </Button>
      <Link className={buttonClass()} to="/">
        {t("Back to Today")}
      </Link>
    </nav>
  </div>
);
