import type { ReactNode } from "react";
import { Button } from "./paper.tsx";
import { t } from "./words.ts";

type StateProps = {
  title: ReactNode;
  heading?: 1 | 2 | 3;
  mark?: string;
  score?: { right: number; of: number };
  label?: ReactNode;
  fact?: ReactNode;
  note?: ReactNode;
  inline?: boolean;
  onRetry?: () => void;
  children?: ReactNode;
};

const Mark = ({ mark, score }: Pick<StateProps, "mark" | "score">) => {
  if (score) {
    return (
      <div className="state-mark state-mark--score jp" aria-hidden="true">
        {score.right}
        <small> / {score.of}</small>
      </div>
    );
  }
  return mark ? <div className="state-mark jp" aria-hidden="true">{mark}</div> : null;
};

const Actions = ({ inline, onRetry, children }: Pick<StateProps, "inline" | "onRetry" | "children">) => {
  if (!onRetry && !children) return null;
  return (
    <div className="state-actions">
      {onRetry && <Button variant={inline ? "secondary" : "primary"} onClick={onRetry}>{t("Try again")}</Button>}
      {children}
    </div>
  );
};

const classOf = (inline: boolean, failed: boolean) =>
  ["state", inline && "state--inline", failed && "state--error"].filter(Boolean).join(" ");

export const State = ({ title, heading = 2, mark, score, label, fact, note, inline = false, onRetry, children }: StateProps) => {
  const Heading = `h${heading}` as const;
  const failed = onRetry !== undefined;
  const caption = label || (failed ? t("Not loaded") : undefined);
  return (
    <section className={classOf(inline, failed)} role={failed ? "alert" : undefined}>
      {!inline && <Mark mark={mark} score={score} />}
      {caption && <p className="caps state-label">{caption}</p>}
      <Heading>{title}</Heading>
      {fact && <p className="state-fact">{fact}</p>}
      {note && <p className="state-note">{note}</p>}
      <Actions inline={inline} onRetry={onRetry}>{children}</Actions>
    </section>
  );
};

export const Loading = ({ children = t("Loading…"), status = false }: { children?: ReactNode; status?: boolean }) => (
  <div className="loading">
    <span className="loading-line" aria-hidden="true" />
    <p role={status ? "status" : undefined}>{children}</p>
  </div>
);
