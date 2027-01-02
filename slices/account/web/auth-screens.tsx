import { useState, type ChangeEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "@ibbun/ui";
import { isShowcase } from "@ibbun/shared";
import { useClient } from "./client.ts";
import { Field, Form, NewPassword, Notice, useOutcome } from "./form.tsx";
import { TryWholeApp } from "./try.tsx";
import { t } from "./words.ts";


// @ts-ignore The root typecheck has no Vite types.
const showcase = () => isShowcase(import.meta.env.VITE_SHOWCASE);

const CHECK_YOUR_EMAIL = "Check your email. If the address can sign up, we sent a link to finish.";

const UNAVAILABLE = "Unavailable in the showcase";

const locked = () => (showcase() ? { disabled: true, placeholder: t(UNAVAILABLE) } : {});

const TryShowcase = ({ enter }: { enter: () => void }) => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const [busy, setBusy] = useState(false);
  if (!showcase()) return null;
  const tryIt = async () => {
    setBusy(true);
    if (await run(client.tryAsGuest(), t("Signed in as a guest."))) enter();
    setBusy(false);
  };
  return (
    <div className="try-showcase">
      <Button disabled={busy} onClick={() => void tryIt()}>
        {t("Try Showcase")}
      </Button>
      <Notice outcome={outcome} />
    </div>
  );
};

export type ScreenProps = { enter: (to: string) => void; stir: () => void };

const useTyped = (stir: () => void) => {
  const [value, setValue] = useState("");
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    setValue(event.target.value);
    stir();
  };
  return { value, onChange };
};

export const SignUp = ({ enter, stir }: ScreenProps) => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const email = useTyped(stir);
  const password = useTyped(stir);
  const [sent, setSent] = useState(false);
  const submit = async () => setSent(await run(client.signUp(email.value, password.value), t(CHECK_YOUR_EMAIL)));
  return (
    <>
      <TryShowcase enter={() => enter("/")} />
      <h1>{t("Sign up")}</h1>
      <Form submit={t("Sign up")} onSubmit={submit} disabled={showcase()}>
        <Field label={t("Email")} type="email" autoComplete="email" required {...email} {...locked()} />
        <NewPassword label={t("Password")} {...password} {...locked()} />
        <Notice outcome={outcome} />
      </Form>
      <div className="account-links">
        <p>
          {t("Already have an account?")} <Link to="/login">{t("Log in")}</Link>
        </p>
        {sent && <Button onClick={() => void run(client.resendVerification(email.value), t(CHECK_YOUR_EMAIL))}>{t("Send the link again")}</Button>}
        {!showcase() && <TryWholeApp />}
      </div>
    </>
  );
};

const returnPath = (next: string | null) => (next?.startsWith("/") && !next.startsWith("//") ? next : "/");

export const Login = ({ enter, stir }: ScreenProps) => {
  const client = useClient();
  const [params] = useSearchParams();
  const { outcome, run } = useOutcome();
  const email = useTyped(stir);
  const password = useTyped(stir);
  const submit = async () => {
    if (await run(client.signIn(email.value, password.value), t("Logged in."))) enter(returnPath(params.get("next")));
  };
  return (
    <>
      <TryShowcase enter={() => enter("/")} />
      {params.get("verified") && <p role="status" className="notice">{t("Email verified. You can log in now.")}</p>}
      {params.get("reset") && <p role="status" className="notice">{t("Password changed. Log in with the new one.")}</p>}
      <h1>{t("Log in")}</h1>
      <Form submit={t("Log in")} onSubmit={submit}>
        <Field label={t("Email")} type="email" autoComplete="email" required {...email} />
        <Field label={t("Password")} type="password" autoComplete="current-password" required {...password} />
        <Notice outcome={outcome} />
      </Form>
      <div className="account-links">
        <Link to="/signup">{t("Sign up")}</Link>
        {!showcase() && <Link to="/forgot-password">{t("Forgot your password?")}</Link>}
        {!showcase() && <TryWholeApp />}
      </div>
    </>
  );
};

export const ForgotPassword = ({ stir }: ScreenProps) => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const email = useTyped(stir);
  return (
    <>
      <h1>{t("Reset your password")}</h1>
      <Form submit={t("Send the link")} onSubmit={() => run(client.requestPasswordReset(email.value), t("If that address has an account, we sent a link."))}>
        <Field label={t("Email")} type="email" autoComplete="email" required {...email} />
        <Notice outcome={outcome} />
      </Form>
      <div className="account-links">
        <Link to="/login">{t("Back to log in")}</Link>
      </div>
    </>
  );
};

export const ResetPassword = ({ stir }: ScreenProps) => {
  const client = useClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { outcome, run } = useOutcome();
  const password = useTyped(stir);
  const token = params.get("token");
  if (!token) {
    return (
      <>
        <h1>{t("Choose a new password")}</h1>
        <p role="alert" className="notice notice--error">{t("This link is not valid. Ask for a new one.")}</p>
        <div className="account-links">
          <Link to="/forgot-password">{t("Reset your password")}</Link>
        </div>
      </>
    );
  }
  const submit = async () => {
    if (await run(client.resetPassword(token, password.value), t("Password changed."))) navigate("/login?reset=1");
  };
  return (
    <>
      <h1>{t("Choose a new password")}</h1>
      <Form submit={t("Change password")} onSubmit={submit}>
        <NewPassword label={t("New password")} {...password} />
        <Notice outcome={outcome} />
      </Form>
    </>
  );
};
