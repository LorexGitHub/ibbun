import type { NavEntry } from "@ibbun/slice";
import { NavLink } from "react-router";

export const AppDock = ({ entries }: { entries: NavEntry[] }) => (
  <nav aria-label="Main" className="wrap dock">
    {entries.map((e) => (
      <NavLink key={e.path} to={e.path} aria-label={e.label} className="dock-link">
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
