import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { buttonClass, GrabCard, useHome } from "@ibbun/ui";
import type { DueResponse } from "../contract.ts";
import { clearUntil, cramHref, fanned, type Outcome } from "./ending.ts";
import { rich, t } from "./words.ts";

const Over = ({ children }: { children: ReactNode }) => <div className="mat-screen review-over" data-whole>{children}</div>;

const Fan = ({ outcomes }: { outcomes: Outcome[] }) => {
  const cards = fanned(outcomes);
  return (
    <ul className="review-fan" aria-label={t("Cards of this session")} style={{ "--cards": cards.length } as CSSProperties}>
      {cards.map(({ pattern }, place) => (
        <li key={place} style={{ "--place": place, "--from-middle": place - (cards.length - 1) / 2 } as CSSProperties}>
          <GrabCard pattern={pattern} />
        </li>
      ))}
    </ul>
  );
};

const Finished = ({ outcomes }: { outcomes: Outcome[] }) => {
  const cram = cramHref(outcomes);
  return (
    <Over>
      <h2>{t("Reviews done")}</h2>
      <p>
        {t("{right} of {of} right first time.", { right: outcomes.filter((o) => o.passed).length, of: outcomes.length })}
      </p>
      <Fan outcomes={outcomes} />
      <nav aria-label={t("Where next")} className="review-ways">
        <Link className={buttonClass({ variant: "primary" })} to="/reading">
          {t("Read a story")}
        </Link>
        {cram && (
          <Link className={buttonClass()} to={cram}>
            {t("Cram the Lapses")}
          </Link>
        )}
        <Link className={buttonClass()} to="/">
          {t("Back to Today")}
        </Link>
      </nav>
    </Over>
  );
};

type Due = Pick<DueResponse, "nextDue" | "limitReached">;

const WhyNone = ({ nextDue, limitReached }: Due) =>
  limitReached ? (
    <>
      <h2>{t("Today's Reviews are done")}</h2>
      <p>
        {rich("The rest come back tomorrow. You can change how many you get a day in {settings}.", { settings: <Link to="/settings">{t("Settings")}</Link> })}
      </p>
    </>
  ) : (
    <>
      <h2>{t("Nothing is due")}</h2>
      <p>{clearUntil(nextDue, new Date()) ?? t("Learn a batch and its Reviews will come due here.")}</p>
    </>
  );

const NothingDue = (due: Due) => {
  const { beside } = useHome();
  return (
    <Over>
      <span className="grab-back review-back" aria-hidden="true" />
      <WhyNone {...due} />
      {beside ? (
        <div className="review-beside" data-alone>
          {beside}
        </div>
      ) : (
        <nav aria-label={t("Where next")} className="review-ways">
          <Link className={buttonClass({ variant: "primary" })} to="/learn">
            {t("Learn new cards")}
          </Link>
        </nav>
      )}
    </Over>
  );
};

export const Ending = ({ outcomes, ...due }: Due & { outcomes: Outcome[] }) =>
  outcomes.length ? <Finished outcomes={outcomes} /> : <NothingDue {...due} />;
