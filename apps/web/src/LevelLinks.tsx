import { NavLink } from "react-router";
import { levelPath, LEVELS } from "./places.ts";

export const LevelLinks = () => (
  <nav aria-label="Levels" className="levels">
    {LEVELS.map((level) => (
      <NavLink key={level.name} to={levelPath(level)} className="level-link">
        {level.name}
      </NavLink>
    ))}
  </nav>
);
