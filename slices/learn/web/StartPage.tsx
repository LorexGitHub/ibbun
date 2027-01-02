import type { CSSProperties } from "react";
import { Button, buttonClass, TableScreen } from "@ibbun/ui";
import type { Batch, Level, State } from "../contract.ts";
import { SourceChooser } from "./SourceChooser.tsx";
import { rich, t } from "./words.ts";

type Props = { state: State; batch: Batch; chosen?: Level; dealing: boolean; onLevel: (level: Level) => void; onStart: () => void };

const headingOf = (count: number, doneForToday: boolean) => {
  if (count > 0) return t(count === 1 ? "{n} new card" : "{n} new cards", { n: count });
  return doneForToday ? t("Today's new cards are done") : t("No new cards here");
};

const WhyNone = ({ doneForToday }: { doneForToday: boolean }) =>
  doneForToday ? (
    <p>
      {rich("More come tomorrow. You can change how many you get a day in {settings}.", { settings: <a href="/settings">{t("Settings")}</a> })}
    </p>
  ) : (
    <p>{t("Nothing new is left at this level. Choose another level, or keep what you learned fresh.")}</p>
  );

const Fan = ({ count }: { count: number }) => (
  <div className="learn-fan" aria-hidden="true" style={{ "--cards": count } as CSSProperties}>
    {Array.from({ length: count }, (_, place) => (
      <span key={place} style={{ "--place": place, "--from-middle": place - (count - 1) / 2 } as CSSProperties}>
        <span className="grab-back" />
      </span>
    ))}
  </div>
);

export const StartPage = ({ state, batch: { items }, chosen, dealing, onLevel, onStart }: Props) => (
  <TableScreen>
    <section className="learn-start" aria-busy={dealing}>
      <h1>{headingOf(items.length, state.doneForToday)}</h1>
      {items.length === 0 && <WhyNone doneForToday={state.doneForToday} />}
      <SourceChooser chosen={chosen ?? state.activeLevels[0] ?? "N5"} onChange={onLevel} />
      {items.length > 0 ? (
        <>
          <Fan count={items.length} />
          <Button variant="primary" hotkey="Enter" disabled={dealing} onClick={onStart}>
            {t("Start")}
          </Button>
        </>
      ) : (
        <a className={buttonClass({ variant: "primary" })} href="/reviews">
          {t("Start Reviews")}
        </a>
      )}
    </section>
  </TableScreen>
);
