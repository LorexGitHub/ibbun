import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Button, DictionaryCredit, LANGUAGES, setLanguage, TableScreen, ThemePicker, useLanguage, useTrial } from "@ibbun/ui";
import type { ActiveSession, CurrentLearner } from "@ibbun/learner/client";
import { useClient } from "./client.ts";
import { Field, Form, Notice, useOutcome } from "./form.tsx";
import { ActiveLevelsSection } from "./levels.tsx";
import { PreferencesSection } from "./preferences.tsx";
import { rich, t } from "./words.ts";

const Paper = ({ title, wide = false, children }: { title: string; wide?: boolean; children: ReactNode }) => (
  <section className="account-paper" data-wide={wide || undefined} aria-label={title}>
    <h2>{title}</h2>
    {children}
  </section>
);

const useLeave = () => {
  const navigate = useNavigate();
  return async (action: Promise<{ ok: boolean }>) => {
    if ((await action).ok) navigate("/login");
  };
};

const ChangeEmail = () => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const [email, setEmail] = useState("");
  return (
    <Form
      quiet
      submit={t("Change email")}
      onSubmit={() => run(client.changeEmail(email), t("We sent a link to the new address. The old one stays in use until you open it."))}
    >
      <Field label={t("New email")} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Notice outcome={outcome} />
    </Form>
  );
};

const ChangePassword = () => {
  const client = useClient();
  const { outcome, run } = useOutcome();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  return (
    <Form quiet submit={t("Change password")} onSubmit={() => run(client.changePassword(current, next), t("Password changed. Your other sessions ended."))}>
      <Field label={t("Current password")} type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      <Field label={t("New password")} type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={next} onChange={(e) => setNext(e.target.value)} />
      <Notice outcome={outcome} />
    </Form>
  );
};

const BROWSERS: [RegExp, string][] = [[/Edg\//, "Edge"], [/OPR\/|Opera/, "Opera"], [/Firefox|FxiOS/, "Firefox"], [/Chrome|CriOS/, "Chrome"], [/Safari/, "Safari"]];
const SYSTEMS: [RegExp, string][] = [[/Windows/, "Windows"], [/Android/, "Android"], [/iPhone|iPad|iOS/, "iOS"], [/Mac OS|Macintosh/, "macOS"], [/CrOS/, "ChromeOS"], [/Linux/, "Linux"]];

export const deviceName = (userAgent: string | null): string => {
  const ua = String(userAgent);
  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1];
  const system = SYSTEMS.find(([re]) => re.test(ua))?.[1];
  if (browser && system) return t("{browser} on {system}", { browser, system });
  return browser ?? system ?? t("Unknown device");
};

const SessionRow = ({ session, onEnd }: { session: ActiveSession; onEnd: () => void }) => (
  <li className="session-row">
    <span>
      {t(session.current ? "{device} (this device), last used {date}" : "{device}, last used {date}", { device: deviceName(session.userAgent), date: session.lastUsedAt.slice(0, 10) })}
    </span>
    {!session.current && <Button onClick={onEnd}>{t("End session")}</Button>}
  </li>
);

const Devices = () => {
  const client = useClient();
  const leave = useLeave();
  const { outcome, run } = useOutcome();
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const load = async () => {
    const r = await client.listSessions();
    if (r.ok) setSessions(r.data);
  };
  useEffect(() => {
    void load();
  }, []);
  const end = async (id: string) => {
    await run(client.endSession(id), t("Session ended."));
    await load();
  };
  return (
    <aside className="account-paper" data-wide aria-label={t("Devices")}>
      <h2>{t("Devices")}</h2>
      <ul className="session-list">
        {sessions.map((s) => (
          <SessionRow key={s.id} session={s} onEnd={() => void end(s.id)} />
        ))}
      </ul>
      <Notice outcome={outcome} />
      <Button onClick={() => void leave(client.signOutEverywhere())}>{t("Log out everywhere")}</Button>
    </aside>
  );
};

const LogOut = () => {
  const client = useClient();
  const leave = useLeave();
  return <Button onClick={() => void leave(client.signOut())}>{t("Log out")}</Button>;
};

const DeleteAccount = () => {
  const client = useClient();
  const navigate = useNavigate();
  const { outcome, run } = useOutcome();
  const [password, setPassword] = useState("");
  const submit = async () => {
    if (await run(client.deleteAccount(password), t("Account deleted."))) navigate("/signup");
  };
  return (
    <div className="account-form">
      <h3>{t("Delete account")}</h3>
      <p>{t("This deletes your account and everything you studied. It can't be undone.")}</p>
      <Form quiet submit={t("Delete my account")} onSubmit={submit}>
        <Field label={t("Password to confirm")} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Notice outcome={outcome} />
      </Form>
    </div>
  );
};

const LanguageChoice = () => {
  const chosen = useLanguage();
  return (
    <div className="account-form">
      <h3>{t("Language of the app")}</h3>
      <div role="radiogroup" aria-label={t("Language of the app")} className="segments">
        {LANGUAGES.map(({ key, name }) => (
          <label key={key} lang={key}>
            <input type="radio" name="language" checked={chosen === key} onChange={() => setLanguage(key)} />
            {name}
          </label>
        ))}
      </div>
      <p>{t("Meanings and translations stay in English.")}</p>
    </div>
  );
};

const Account = ({ email }: { email: string }) => (
  <Paper title={t("Account")}>
    <p>
      {rich("Signed in as {email}", { email: <strong className="settings-email">{email}</strong> })}
    </p>
    <ChangeEmail />
    <ChangePassword />
    <LogOut />
    <DeleteAccount />
  </Paper>
);

export const Settings = () => {
  const client = useClient();
  const { active: trying } = useTrial();
  const navigate = useNavigate();
  const [learner, setLearner] = useState<CurrentLearner | null>(null);
  useEffect(() => {
    void client.session().then((r) => (r.ok && r.data ? setLearner(r.data) : navigate("/login")));
  }, [client]);
  if (!learner) return null;
  return (
    <TableScreen>
      <h1 className="settings-title">{t("Settings")}</h1>
      <div className="settings">
        <Paper title={t("Look")} wide>
          <ThemePicker />
          <LanguageChoice />
        </Paper>
        <Paper title={t("Study")}>
          <ActiveLevelsSection />
          <PreferencesSection />
        </Paper>
        {!trying && (
          <>
            <Account email={learner.email} />
            <Devices />
          </>
        )}
        <Paper title={t("Credits")} wide>
          <DictionaryCredit />
          <a href="/credits">{t("All sources and licences")}</a>
        </Paper>
      </div>
    </TableScreen>
  );
};
