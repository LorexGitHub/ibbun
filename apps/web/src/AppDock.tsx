import type { NavEntry } from "@ibbun/slice";
import { NavLink } from "react-router";

/** The app's map, printed on the sea in the seabed (ADR 0024): one glyph per place, its name on hover and focus, a line under the current one. */
export const AppDock = ({ entries }: { entries: NavEntry[] }) => (
  <nav aria-label="Main" className="wrap dock">
    {entries.map((e) => (
      <NavLink key={e.path} to={e.path} end={e.path === "/"} aria-label={e.label} className="dock-link">
        <span lang="ja" aria-hidden="true">
          {e.glyph}
        </span>
        <span className="dock-tip" aria-hidden="true">
          {e.label}
        </span>
      </NavLink>
    ))}
  </nav>
);
