import { useState, type ChangeEvent, type ComponentType, type MouseEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, TableScreen } from "@ibbun/ui";
import { isShowcase } from "@ibbun/shared";
import { useClient } from "./client.ts";
import { Field, Form, Gate, Notice, useOutcome } from "./form.tsx";
import { CardSheet, type Picked } from "./box/CardSheet.tsx";
import { Still } from "./box/Still.tsx";
import "./box/box.css";
import { useBox } from "./box/use-box.ts";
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

export const SignUp = () => {
  const client = useClient();
  const navigate = useNavigate();
  const { outcome, run } = useOutcome();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const submit = async () => setSent(await run(client.signUp(email, password), CHECK_YOUR_EMAIL));
  return (
    <Gate title="Sign up" above={<TryShowcase enter={() => navigate("/")} />}>
      <Form submit="Sign up" onSubmit={submit} disabled={showcase()}>
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} {...locked()} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          {...locked()}
        />
        <p>12 to 128 characters.</p>
        <Notice outcome={outcome} />
      </Form>
      {sent && (
        <Button onClick={() => void run(client.resendVerification(email), CHECK_YOUR_EMAIL)}>Send the link again</Button>
      )}
      {!showcase() && <TryWholeApp />}
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </Gate>
  );
};

const returnPath = (next: string | null) => (next?.startsWith("/") && !next.startsWith("//") ? next : "/");

export const Login = () => {
  const client = useClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { outcome, run } = useOutcome();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [picked, setPicked] = useState<Picked>();
  const { host, form, picture, stir, leave } = useBox(setPicked);
  const [leaving, setLeaving] = useState(false);
  const enter = (to: string) => {
    setLeaving(true);
    leave(() => navigate(to));
  };
  const submit = async () => {
    if (await run(client.signIn(email, password), "Logged in.")) enter(returnPath(params.get("next")));
  };
  const typed = (keep: (value: string) => void) => (event: ChangeEvent<HTMLInputElement>) => {
    keep(event.target.value);
    stir();
  };
  const pickStill = ({ target, clientX: x, clientY: y }: MouseEvent) => {
    const card = picture === "still" && (target as Element).closest<HTMLElement>(".still-card");
    if (card) setPicked({ place: Number(card.dataset.place), x, y });
  };
  return (
    <section className="box-login" data-picture={picture}>
      <button type="button" className="btn box-look" onClick={() => setPicked({ place: 0, x: innerWidth / 2, y: 0 })}>
        Look at the cards
      </button>
      {picked && <CardSheet picked={picked} onNext={() => setPicked({ ...picked, place: picked.place + 1 })} onClose={() => setPicked(undefined)} />}
      <div ref={host} className="box-picture" aria-hidden="true" onClick={pickStill}>
        <Still />
      </div>
      <div ref={form} className="account-paper" inert={leaving}>
        <TryShowcase enter={() => enter("/")} />
        {params.get("verified") && <p role="status" className="notice">Email verified. You can log in now.</p>}
        {params.get("reset") && <p role="status" className="notice">Password changed. Log in with the new one.</p>}
        <h1>Log in</h1>
        <Form submit="Log in" onSubmit={submit} disabled={showcase()}>
          <Field label="Email" type="email" autoComplete="email" required value={email} onChange={typed(setEmail)} {...locked()} />
          <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={typed(setPassword)} {...locked()} />
          <Notice outcome={outcome} />
        </Form>
        <div className="account-links">
          <Link to="/signup">Sign up</Link>
          <Link to="/forgot-password">Forgot your password?</Link>
          {!showcase() && <TryWholeApp />}
        </div>
      </div>
    </section>
  );
};

export const ForgotPassword = () => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const [email, setEmail] = useState("");
  return (
    <Gate title="Reset your password">
      <Form
        submit="Send the link"
        onSubmit={() => run(client.requestPasswordReset(email), "If that address has an account, we sent a link.")}
      >
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Notice outcome={outcome} />
      </Form>
      <Link to="/login">Back to log in</Link>
    </Gate>
  );
};

export const ResetPassword = () => {
  const client = useClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { outcome, run } = useOutcome();
  const [password, setPassword] = useState("");
  const token = params.get("token");
  if (!token) {
    return (
      <Gate title="Choose a new password">
        <p role="alert" className="notice notice--error">This link is not valid. Ask for a new one.</p>
        <Link to="/forgot-password">Reset your password</Link>
      </Gate>
    );
  }
  const submit = async () => {
    if (await run(client.resetPassword(token, password), "Password changed.")) navigate("/login?reset=1");
  };
  return (
    <Gate title="Choose a new password">
      <Form submit="Change password" onSubmit={submit}>
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Notice outcome={outcome} />
      </Form>
    </Gate>
  );
};

export const onTable = (Body: ComponentType) => () => (
  <TableScreen>
    <Body />
  </TableScreen>
);
