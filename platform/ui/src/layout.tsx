import type { ReactNode } from "react";
import { Footer } from "./attribution.tsx";
import { Doors } from "./doors.tsx";

type Frame = { notice?: ReactNode; nav?: ReactNode; aside?: ReactNode; dock?: ReactNode; shut?: boolean; children: ReactNode };

export const Layout = ({ notice, nav, aside, dock, shut = false, children }: Frame) => (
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
