import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { Button, Card, Input, STILL, useWater } from "@ibbun/ui";
import type { Result } from "@ibbun/learner/client";
import "./account.css";

export type Outcome = { ok: boolean; text: string };

export const useOutcome = () => {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const run = async (action: Promise<Result<unknown>>, success: string): Promise<boolean> => {
    const result = await action;
    setOutcome(result.ok ? { ok: true, text: success } : { ok: false, text: result.message });
    return result.ok;
  };
  return { outcome, run, clear: () => setOutcome(null) };
};

export const Notice = ({ outcome }: { outcome: Outcome | null }) =>
  outcome && (
    <p role={outcome.ok ? "status" : "alert"} className={outcome.ok ? "notice" : "notice notice--error"}>
      {outcome.text}
    </p>
  );

export const Field = ({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="field">
    <span>{label}</span>
    <Input {...input} />
  </label>
);

export const Form = ({
  submit,
  onSubmit,
  disabled = false,
  children,
}: {
  submit: string;
  onSubmit: () => Promise<unknown>;
  disabled?: boolean;
  children: ReactNode;
}) => {
  const send = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit();
  };
  return (
    <form className="account-form" onSubmit={send}>
      {children}
      <Button type="submit" variant="primary" disabled={disabled}>
        {submit}
      </Button>
    </form>
  );
};

export const Split = ({ title, above, children }: { title: string; above?: ReactNode; children: ReactNode }) => {
  useWater(STILL);
  return (
    <section className="account-split">
      <div className="account-panel">
        <p className="account-line" lang="ja">
          一文ずつ。
        </p>
        <p>One sentence at a time.</p>
        <p>Learn Japanese Grammar Points one by one, then read texts that use them.</p>
      </div>
      <div className="account-side">
        {above}
        <h1>{title}</h1>
        {children}
      </div>
    </section>
  );
};

export const Screen = ({ title, children }: { title: string; children: ReactNode }) => {
  useWater(STILL);
  return (
    <section className="account-screen">
      <h1>{title}</h1>
      <Card className="account-card">{children}</Card>
    </section>
  );
};
