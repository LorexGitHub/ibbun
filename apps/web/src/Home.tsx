import { buttonClass, TableScreen } from "@ibbun/ui";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { t } from "./words.ts";

const INSIDE = [
  { name: "Learn", about: "Meet new cards through real sentences." },
  { name: "Reviews", about: "Take the card that fits, before you forget it." },
  { name: "Read", about: "A story written from the cards you know." },
] as const;

const Inside = () => (
  <section className="inside" aria-labelledby="inside-heading">
    <h2 id="inside-heading">{t("What's inside")}</h2>
    <p>{t("Learn Japanese grammar card by card, then read stories that use it.")}</p>
    <ul>
      {INSIDE.map(({ name, about }) => (
        <li key={name}>
          <h3>{t(name)}</h3>
          <p>{t(about)}</p>
        </li>
      ))}
    </ul>
  </section>
);

const WayIn = () => (
  <div className="welcome">
    <h1>{t("One sentence at a time.")}</h1>
    <Link className={buttonClass({ variant: "primary" })} to="/signup">
      {t("Sign up")}
    </Link>
    <Link className={buttonClass()} to="/login">
      {t("Log in")}
    </Link>
  </div>
);

export const Welcome = ({ door }: { door?: ReactNode }) =>
  door ? (
    <>
      {door}
      <div className="below-door">
        <Inside />
      </div>
    </>
  ) : (
    <TableScreen>
      <WayIn />
      <Inside />
    </TableScreen>
  );
