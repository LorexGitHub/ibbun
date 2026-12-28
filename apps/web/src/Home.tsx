import { buttonClass, TableScreen } from "@ibbun/ui";
import type { ReactNode } from "react";
import { Link } from "react-router";

const INSIDE = [
  { name: "Learn", about: "Meet new cards through real sentences." },
  { name: "Reviews", about: "Take the card that fits, before you forget it." },
  { name: "Read", about: "A story written from the cards you know." },
];

const Inside = () => (
  <section className="inside" aria-labelledby="inside-heading">
    <h2 id="inside-heading">What's inside</h2>
    <p>Learn Japanese grammar card by card, then read stories that use it.</p>
    <ul>
      {INSIDE.map(({ name, about }) => (
        <li key={name}>
          <h3>{name}</h3>
          <p>{about}</p>
        </li>
      ))}
    </ul>
  </section>
);

const WayIn = () => (
  <div className="welcome">
    <h1>One sentence at a time.</h1>
    <Link className={buttonClass({ variant: "primary" })} to="/signup">
      Sign up
    </Link>
    <Link className={buttonClass()} to="/login">
      Log in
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
