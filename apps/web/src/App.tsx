import type { NavEntry } from "@ibbun/slice";
import { buttonClass, KarutaLayout, KeyMark, Layout, LevelFilter, onGoTo, SessionCountSlot, TrialContext, useKey, useLevelFilter, useSystemModeSync } from "@ibbun/ui";
import { MotionConfig } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { Toaster } from "@/vendor/ui/sonner";
import { AccountMenu } from "./AccountMenu.tsx";
import { AppDock } from "./AppDock.tsx";
import { CommandMenu, CommandTrigger, useCommandKey } from "./CommandMenu.tsx";
import { Welcome } from "./Home.tsx";
import { LevelLinks } from "./LevelLinks.tsx";
import { dockEntries, sessionAt, takesLevel, visibleTo, welcomeEntries, type Who } from "./places.ts";
import type { Shell } from "./slices.ts";
import { TrialNotice } from "./trial/TrialNotice.tsx";
import { useTrialShell, type TrialPort } from "./trial/use-trial-shell.ts";
import { WakingDatabase } from "./WakingDatabase.tsx";
import { client, useWho } from "./who.ts";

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
    return <Welcome entries={welcomeEntries(visibleTo(shell.nav, who))} door={door} />;
  }
  return <Slot shell={shell} name="home" />;
};

const DoneForNow = () => {
  const navigate = useNavigate();
  useKey("Escape", () => navigate("/"));
  return (
    <Link className={buttonClass()} to="/" aria-keyshortcuts="Escape">
      Done for now
      <KeyMark of="Escape" />
    </Link>
  );
};

const SessionName = ({ session }: { session: NavEntry }) => (
  <span className="session-name">
    <span className="jp" lang="ja" aria-hidden>
      {session.glyph}
    </span>
    {session.label}
    <SessionCountSlot />
  </span>
);

const useLevels = (nav: NavEntry[], who: Who, pathname: string, map: boolean) => {
  const filtered = useLevelFilter() !== undefined && who.state === "in" && takesLevel(nav, pathname);
  if (filtered) return <LevelFilter />;
  return map ? <LevelLinks /> : undefined;
};

const frameOf = (session: NavEntry | undefined) => (session?.look === "karuta" ? KarutaLayout : Layout);

const LogInFirst = () => {
  const { pathname, search } = useLocation();
  return <Navigate replace to={`/login?next=${encodeURIComponent(pathname + search)}`} />;
};

const Screens = ({ shell, who, session, showcase }: { shell: Shell; who: Who; session: NavEntry | undefined; showcase: boolean | undefined }) => {
  if (who.state === "loading" && showcase) return <WakingDatabase />;
  if (session && who.state === "out") return <LogInFirst />;
  return (
    <Routes>
      {shell.routes.map((r) => (
        <Route key={r.path} path={r.path} element={<r.component />} />
      ))}
      <Route path="*" element={<Home shell={shell} who={who} />} />
    </Routes>
  );
};

const useSignOut = (setWho: (who: Who) => void, endTrial: (() => void) | undefined) => {
  const navigate = useNavigate();
  return async () => {
    if (endTrial) return endTrial();
    const result = await client.signOut();
    if (!result.ok) return void toast.error("You're still logged in.", { description: result.message });
    setWho({ state: "out" });
    navigate("/");
    toast("Logged out. See you next time.");
  };
};

export const App = ({ shell, initialWho, showcase, trial: port }: { shell: Shell; initialWho?: Who; showcase?: boolean; trial?: TrialPort }) => {
  const { pathname, key } = useLocation();
  const { trial, visit, end } = useTrialShell(port);
  const [fetched, setWho] = useWho(key);
  const who = initialWho ?? fetched;
  const nav = visibleTo(shell.nav, who);
  const session = sessionAt(nav, pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = useCallback(() => setMenuOpen(true), []);
  useCommandKey(openMenu);
  useEffect(() => onGoTo(openMenu), [openMenu]);
  useSystemModeSync();

  const signOut = useSignOut(setWho, end);

  const map = who.state === "in" && !session;
  const dock = map ? <AppDock entries={dockEntries(nav)} /> : undefined;
  const levels = useLevels(nav, who, pathname, map);
  const Frame = frameOf(session);
  const sessionName = session && <SessionName session={session} />;
  const aside = session ? (
    <DoneForNow />
  ) : (
    <>
      <CommandTrigger onOpen={openMenu} />
      <AccountMenu who={who} nav={nav} onSignOut={signOut} />
    </>
  );

  return (
    <TrialContext.Provider value={trial}>
      <MotionConfig reducedMotion="user">
        <Frame notice={<TrialNotice />} nav={(sessionName || levels) && <>{sessionName}{levels}</>} aside={aside} dock={dock}>
          <Screens key={visit} shell={shell} who={who} session={session} showcase={showcase} />
        </Frame>
        <CommandMenu open={menuOpen} onOpenChange={setMenuOpen} nav={nav} who={who} onSignOut={signOut} />
        <Toaster position="top-center" />
      </MotionConfig>
    </TrialContext.Provider>
  );
};
