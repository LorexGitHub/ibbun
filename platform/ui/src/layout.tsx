import type { ReactNode } from "react";
import { Footer } from "./attribution.tsx";
import { Mark } from "./mark.tsx";
import { Sea, TideProvider } from "./tide.tsx";

/**
 * Every screen's frame in Tide (ADR 0024): the one sea behind everything, which outlives the screens,
 * a quiet top line in the sky with the seal as the way home, what the app puts beside it (the levels, or a session's name)
 * and an aside (search, account), the screen, and in the seabed the dock when there is one and the EDRDG footer.
 */
export const Layout = ({ nav, aside, dock, children }: { nav?: ReactNode; aside?: ReactNode; dock?: ReactNode; children: ReactNode }) => (
  <TideProvider>
    <Sea />
    <div className="app">
      <header className="wrap app-nav" data-tide="sky">
        <a className="brand" href="/" aria-label="ibbun">
          <Mark />
        </a>
        {nav && <div className="nav-links">{nav}</div>}
        <div className="nav-aside">{aside}</div>
      </header>
      <main className="wrap app-main tide-scroll" data-tide="sky">
        {children}
      </main>
      <div className="app-dock" data-tide="seabed">
        {dock}
        <Footer />
      </div>
    </div>
  </TideProvider>
);
