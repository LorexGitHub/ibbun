import { useId, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { Button, Input, ReadingCard } from "@ibbun/ui";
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

export const NewPassword = (input: { label: string } & InputHTMLAttributes<HTMLInputElement>) => {
  const hint = useId();
  return (
    <div className="new-password">
      <Field type="password" autoComplete="new-password" minLength={12} maxLength={128} required aria-describedby={hint} {...input} />
      <p id={hint}>12 to 128 characters.</p>
    </div>
  );
};

export const Form = ({
  submit,
  onSubmit,
  disabled = false,
  quiet = false,
  children,
}: {
  submit: string;
  onSubmit: () => Promise<unknown>;
  disabled?: boolean;
  quiet?: boolean;
  children: ReactNode;
}) => {
  const send = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit();
  };
  return (
    <form className="account-form" onSubmit={send}>
      {children}
      <Button type="submit" variant={quiet ? "secondary" : "primary"} disabled={disabled}>
        {submit}
      </Button>
    </form>
  );
};

export const Gate = ({ children }: { children: ReactNode }) => (
  <section className="gate">
    <ReadingCard translation="One sentence at a time. Learn Japanese grammar card by card, then read stories that use it.">一文ずつ。</ReadingCard>
    <div className="account-paper">{children}</div>
  </section>
);
