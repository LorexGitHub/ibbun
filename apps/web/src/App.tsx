import type { NavEntry } from "@ibbun/slice";
import { buttonClass, HomeContext, KarutaLayout, KeyMark, Layout, LevelFilter, onGoTo, TrialContext, useKey, useLevelFilter, usePassage, SlotContext, useSystemModeSync, WayOutContext, type Waiting, type WayOut } from "@ibbun/ui";
import { MotionConfig } from "motion/react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate, type Location } from "react-router";
import { toast } from "sonner";
import { Toaster } from "@/vendor/ui/sonner";
import { AccountMenu } from "./AccountMenu.tsx";
import { AppDock } from "./AppDock.tsx";
import { CommandMenu, CommandTrigger, useCommandKey } from "./CommandMenu.tsx";
import { Welcome } from "./Home.tsx";
import { LevelLinks } from "./LevelLinks.tsx";
import { dockEntries, takesLevel, visibleTo, welcomeEntries, type Who } from "./places.ts";
import type { Shell } from "./slices.ts";
import { picksOwnLevel, roomAt, SessionName, TableRail, TableTitle, useTable } from "./table.tsx";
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

const TODAY: WayOut = { to: "/", label: "Done" };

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

const useLevels = (nav: NavEntry[], who: Who, pathname: string, map: boolean) => {
  const filtered = useLevelFilter() !== undefined && who.state === "in" && takesLevel(nav, pathname) && !picksOwnLevel(pathname);
  if (filtered) return <LevelFilter />;
  return map ? <LevelLinks /> : undefined;
};

type Standing = { nav: NavEntry[]; session: NavEntry | undefined; resting: boolean; karuta: boolean; pathname: string; counts: Waiting };

const titleOf = ({ session, resting, counts }: Standing) => (resting ? <TableTitle count={counts["/"]} /> : session && <SessionName session={session} />);

const dockOf = ({ nav, karuta, pathname, counts }: Standing, map: boolean) => {
  if (!map) return null;
  return karuta ? <TableRail nav={nav} counts={counts} at={pathname} /> : <AppDock entries={dockEntries(nav)} />;
};

const Unpainted = ({ children }: { children: ReactNode }) => <main>{children}</main>;

const frameOf = ({ karuta }: Standing, unknown: boolean) => {
  if (unknown) return Unpainted;
  return karuta ? KarutaLayout : Layout;
};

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
    if (!result.ok) return void toast.error("You're still logged in.", { description: result.message });
    setWho({ state: "out" });
    navigate("/");
    toast("Logged out. See you next time.");
  };
};

export const App = ({ shell, initialWho, showcase, trial: port }: { shell: Shell; initialWho?: Who; showcase?: boolean; trial?: TrialPort }) => {
  const asked = useLocation();
  const { shown: at, shut } = usePassage(asked, roomAt(asked.pathname));
  const { pathname, key } = at;
  const { trial, visit, end } = useTrialShell(port);
  const [fetched, setWho] = useWho(key);
  const who = initialWho ?? fetched;
  const nav = visibleTo(shell.nav, who);
  const beside = useMemo(() => <Slot shell={shell} name="home-beside" />, [shell]);
  const { session, resting, karuta, place, counts, home } = useTable({ nav, routes: shell.routes, who, pathname, visit: key, beside });
  const slot = useCallback((name: string) => <Slot shell={shell} name={name} />, [shell]);
  const [way, setWay] = useState<WayOut | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = useCallback(() => setMenuOpen(true), []);
  useCommandKey(openMenu);
  useEffect(() => onGoTo(openMenu), [openMenu]);
  useSystemModeSync();

  const signOut = useSignOut(setWho, end);

  const map = who.state === "in" && !session;
  const standing = { nav, session, resting, karuta, pathname, counts };
  const levels = useLevels(nav, who, pathname, map && !karuta);
  const Frame = frameOf(standing, pathname === "/" && who.state === "loading" && !showcase);
  const title = titleOf(standing);
  const aside = session ? (
    <Leave way={way ?? TODAY} />
  ) : (
    <>
      <CommandTrigger onOpen={openMenu} />
      <AccountMenu who={who} nav={nav} onSignOut={signOut} />
    </>
  );

  return (
    <TrialContext.Provider value={trial}>
      <MotionConfig reducedMotion="user">
        <Frame notice={<TrialNotice />} nav={barOf(title, levels)} aside={aside} dock={dockOf(standing, map)} {...(karuta && { shut })}>
          <HomeContext value={home}>
            <WayOutContext value={setWay}>
              <SlotContext value={slot}>
                <Screens key={visit} shell={shell} who={who} place={place} showcase={showcase} at={at} />
              </SlotContext>
            </WayOutContext>
          </HomeContext>
        </Frame>
        <CommandMenu open={menuOpen} onOpenChange={setMenuOpen} nav={nav} who={who} onSignOut={signOut} />
        <Toaster position="top-center" />
      </MotionConfig>
    </TrialContext.Provider>
  );
};
