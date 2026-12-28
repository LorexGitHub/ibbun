import { useState, type ChangeEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "@ibbun/ui";
import { isShowcase } from "@ibbun/shared";
import { useClient } from "./client.ts";
import { Field, Form, Gate, NewPassword, Notice, useOutcome } from "./form.tsx";
import { TryWholeApp } from "./try.tsx";

// @ts-ignore The root typecheck has no Vite types.
const showcase = () => isShowcase(import.meta.env.VITE_SHOWCASE);

const CHECK_YOUR_EMAIL = "Check your email. If the address can sign up, we sent a link to finish.";

const UNAVAILABLE = "Unavailable in the showcase";

const locked = () => (showcase() ? { disabled: true, placeholder: UNAVAILABLE } : {});

const TryShowcase = ({ enter }: { enter: () => void }) => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const [busy, setBusy] = useState(false);
  if (!showcase()) return null;
  const tryIt = async () => {
    setBusy(true);
    if (await run(client.tryAsGuest(), "Signed in as a guest.")) enter();
    setBusy(false);
  };
  return (
    <div className="try-showcase">
      <Button disabled={busy} onClick={() => void tryIt()}>
        Try Showcase
      </Button>
      {busy && <p role="status">Just 10 seconds. The showcase database is loading...</p>}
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
  const submit = async () => setSent(await run(client.signUp(email.value, password.value), CHECK_YOUR_EMAIL));
  return (
    <>
      <TryShowcase enter={() => enter("/")} />
      <h1>Sign up</h1>
      <Form submit="Sign up" onSubmit={submit} disabled={showcase()}>
        <Field label="Email" type="email" autoComplete="email" required {...email} {...locked()} />
        <NewPassword label="Password" {...password} {...locked()} />
        <Notice outcome={outcome} />
      </Form>
      <div className="account-links">
        <p>
          Already have an account? <Link to="/login">Log in</Link>
        </p>
        {sent && <Button onClick={() => void run(client.resendVerification(email.value), CHECK_YOUR_EMAIL)}>Send the link again</Button>}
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
    if (await run(client.signIn(email.value, password.value), "Logged in.")) enter(returnPath(params.get("next")));
  };
  return (
    <>
      <TryShowcase enter={() => enter("/")} />
      {params.get("verified") && <p role="status" className="notice">Email verified. You can log in now.</p>}
      {params.get("reset") && <p role="status" className="notice">Password changed. Log in with the new one.</p>}
      <h1>Log in</h1>
      <Form submit="Log in" onSubmit={submit} disabled={showcase()}>
        <Field label="Email" type="email" autoComplete="email" required {...email} {...locked()} />
        <Field label="Password" type="password" autoComplete="current-password" required {...password} {...locked()} />
        <Notice outcome={outcome} />
      </Form>
      <div className="account-links">
        <Link to="/signup">Sign up</Link>
        <Link to="/forgot-password">Forgot your password?</Link>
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
      <h1>Reset your password</h1>
      <Form submit="Send the link" onSubmit={() => run(client.requestPasswordReset(email.value), "If that address has an account, we sent a link.")}>
        <Field label="Email" type="email" autoComplete="email" required {...email} />
        <Notice outcome={outcome} />
      </Form>
      <div className="account-links">
        <Link to="/login">Back to log in</Link>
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
        <h1>Choose a new password</h1>
        <p role="alert" className="notice notice--error">This link is not valid. Ask for a new one.</p>
        <div className="account-links">
          <Link to="/forgot-password">Reset your password</Link>
        </div>
      </>
    );
  }
  const submit = async () => {
    if (await run(client.resetPassword(token, password.value), "Password changed.")) navigate("/login?reset=1");
  };
  return (
    <>
      <h1>Choose a new password</h1>
      <Form submit="Change password" onSubmit={submit}>
        <NewPassword label="New password" {...password} />
        <Notice outcome={outcome} />
      </Form>
    </>
  );
};

export const Welcome = () => {
  const navigate = useNavigate();
  return (
    <Gate>
      <SignUp enter={navigate} stir={() => {}} />
    </Gate>
  );
};
