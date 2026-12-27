import type { ReactNode } from "react";
import { Footer } from "./attribution.tsx";
import { Doors } from "./doors.tsx";
import { Mark } from "./mark.tsx";
import { Sea, TideProvider } from "./tide.tsx";

type Frame = { notice?: ReactNode; nav?: ReactNode; aside?: ReactNode; dock?: ReactNode; shut?: boolean; children: ReactNode };

export const KarutaLayout = ({ notice, nav, aside, dock, shut = false, children }: Frame) => (
  <div className="karuta">
    <div className="karuta-room">
      <div className="karuta-stage">
        {notice}
        <main className="karuta-main">
          <header className="karuta-bar">
            {nav}
            <div className="karuta-aside">{aside}</div>
          </header>
          {children}
        </main>
        <Footer />
      </div>
      <Doors shut={shut} />
    </div>
    {dock}
  </div>
);

export const Layout = ({ notice, nav, aside, dock, children }: Frame) => (
  <TideProvider>
    <Sea />
    <div className="app">
      {notice}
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
