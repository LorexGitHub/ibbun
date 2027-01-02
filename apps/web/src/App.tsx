import type { NavEntry } from "@ibbun/slice";
import { buttonClass, HomeContext, KeyMark, LanguageSwitch, Layout, LevelFilter, TrialContext, useKey, useLevelFilter, useLanguage, usePassage, SlotContext, useSystemModeSync, WayOutContext, type Waiting, type WayOut } from "@ibbun/ui";
import { MotionConfig } from "motion/react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate, type Location } from "react-router";
import { toast } from "sonner";
import { Toaster } from "@/vendor/ui/sonner";
import { AccountMenu } from "./AccountMenu.tsx";
import { Welcome } from "./Home.tsx";
import { atDoor, takesLevel, visibleTo, type Who } from "./places.ts";
import type { Shell } from "./slices.ts";
import { useReadAhead } from "./opening-reads.ts";
import { leftFrom, picksOwnLevel, roomAt, SessionName, TableRail, TableTitle, useTable } from "./table.tsx";
import { TrialNotice } from "./trial/TrialNotice.tsx";
import { useTrialShell, type TrialPort } from "./trial/use-trial-shell.ts";
import { WakingDatabase } from "./WakingDatabase.tsx";
import { client, useWho } from "./who.ts";
import { message, t } from "./words.ts";

export const Slot = ({ shell, name }: { shell: Shell; name: string }) => (
  <>
    {shell.widgets
      .filter((w) => w.slot === name)
      .map((w, i) => (
        <w.component key={i} />
      ))}
  </>
);

const Home = ({ shell, who }: { shell: Shell; who: Who }) => {
  if (who.state === "loading") return null;
  if (who.state === "out") {
    const door = shell.widgets.some((w) => w.slot === "welcome") && <Slot shell={shell} name="welcome" />;
    return <Welcome door={door} />;
  }
  return <Slot shell={shell} name="home" />;
};

const today = (): WayOut => ({ to: "/", label: t("Done") });

const Leave = ({ way: { to, label } }: { way: WayOut }) => {
  const navigate = useNavigate();
  useKey("Escape", () => navigate(to));
  return (
    <Link className={buttonClass()} to={to} aria-keyshortcuts="Escape">
      {label}
      <KeyMark of="Escape" />
    </Link>
  );
};

const LogIn = () => (
  <Link className={buttonClass()} to="/login">
    {t("Log in")}
  </Link>
);

const Aside = ({ session, way, at, who }: { session: NavEntry | undefined; way: WayOut | null; at: string; who: Who }) => {
  if (session) return <Leave way={way ?? today()} />;
  return (
    who.state === "out" && (
      <>
        <LanguageSwitch />
        {!atDoor(at, who) && <LogIn />}
      </>
    )
  );
};

const useLevels = (nav: NavEntry[], who: Who, pathname: string) =>
  useLevelFilter() !== undefined && who.state === "in" && takesLevel(nav, pathname) && !picksOwnLevel(pathname) && <LevelFilter />;

type Standing = { session: NavEntry | undefined; resting: boolean; counts: Waiting };

const titleOf = ({ session, resting, counts }: Standing) => (resting ? <TableTitle count={counts["/"]} /> : session && <SessionName session={session} />);

const Unpainted = ({ children }: { children: ReactNode }) => <main>{children}</main>;

const barOf = (title: ReactNode, levels: ReactNode) => (title || levels) && <>{title}{levels}</>;

const LogInFirst = () => {
  const { pathname, search } = useLocation();
  return <Navigate replace to={`/login?next=${encodeURIComponent(pathname + search)}`} />;
};

const Screens = ({ shell, who, place, showcase, at }: { shell: Shell; who: Who; place: NavEntry | undefined; showcase: boolean | undefined; at: Location }) => {
  if (who.state === "loading" && showcase) return <WakingDatabase />;
  if (place?.session && who.state === "out") return <LogInFirst />;
  return (
    <Routes location={at}>
      {shell.routes.map((r) => (
        <Route key={r.path} path={r.path} element={<r.component />} />
      ))}
      <Route path="/" element={<Home key={at.key} shell={shell} who={who} />} />
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  );
};

const useSignOut = (setWho: (who: Who) => void, endTrial: (() => void) | undefined) => {
  const navigate = useNavigate();
  return async () => {
    if (endTrial) return endTrial();
    const result = await client.signOut();
    if (!result.ok) return void toast.error(t("You're still logged in."), { description: message(result.message) });
    setWho({ state: "out" });
    navigate("/");
    toast(t("Logged out. See you next time."));
  };
};

export const App = ({ shell, initialWho, showcase, trial: port, readAhead }: { shell: Shell; initialWho?: Who; showcase?: boolean; trial?: TrialPort; readAhead?: (paths: string[]) => void }) => {
  const asked = useLocation();
  const { shown: at, shut } = usePassage(asked, roomAt(asked.pathname), leftFrom(asked.pathname));
  const { pathname, key } = at;
  const { trial, visit, end } = useTrialShell(port);
  const [fetched, setWho] = useWho(key);
  const who = initialWho ?? fetched;
  const nav = visibleTo(shell.nav, who);
  const spoken = useLanguage();
  useReadAhead({ shell, asked, shown: at, loggedIn: who.state === "in", start: readAhead });
  const beside = useMemo(() => <Slot shell={shell} name="home-beside" />, [shell, spoken]);
  const { session, resting, place, counts, home } = useTable({ nav, who, pathname, visit: key, beside });
  const slot = useCallback((name: string) => <Slot shell={shell} name={name} />, [shell, spoken]);
  const [way, setWay] = useState<WayOut | null>(null);
  useSystemModeSync();

  const signOut = useSignOut(setWho, end);

  const account = who.state === "in" && !session && <AccountMenu learner={who.learner} nav={nav} onSignOut={signOut} />;
  const levels = useLevels(nav, who, pathname);
  const Frame = pathname === "/" && who.state === "loading" && !showcase ? Unpainted : Layout;
  const title = titleOf({ session, resting, counts });

  return (
    <TrialContext.Provider value={trial}>
      <MotionConfig reducedMotion="user">
        <Frame notice={<TrialNotice />} nav={barOf(title, levels)} aside={<Aside session={session} way={way} at={pathname} who={who} />} dock={account && <TableRail nav={nav} counts={counts} at={pathname} foot={account} />} shut={shut}>
          <HomeContext value={home}>
            <WayOutContext value={setWay}>
              <SlotContext value={slot}>
                <Screens key={visit} shell={shell} who={who} place={place} showcase={showcase} at={at} />
              </SlotContext>
            </WayOutContext>
          </HomeContext>
        </Frame>
        <Toaster position="top-center" />
      </MotionConfig>
    </TrialContext.Provider>
  );
};
