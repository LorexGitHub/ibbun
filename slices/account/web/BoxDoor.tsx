import { useCallback, useState, type ComponentType, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { GrabCard } from "@ibbun/ui";
import { ForgotPassword, Login, ResetPassword, SignUp, type ScreenProps } from "./auth-screens.tsx";
import { cardAt } from "./box/cards.ts";
import { CardSheet } from "./box/CardSheet.tsx";
import { frameOf, isTall } from "./box/ring.ts";
import { Still } from "./box/Still.tsx";
import "./box/box.css";
import { useBox } from "./box/use-box.ts";
import { t } from "./words.ts";

const SCREENS = {
  "/": SignUp,
  "/signup": SignUp,
  "/login": Login,
  "/forgot-password": ForgotPassword,
  "/reset-password": ResetPassword,
} satisfies Record<string, ComponentType<ScreenProps>>;

const DOOR_PATHS = Object.keys(SCREENS) as (keyof typeof SCREENS)[];

export const ROUTED_DOORS = DOOR_PATHS.filter((path) => path !== "/");

// why: every door's route holds this one component, so React keeps the box open from one door to the next.
export const BoxDoor = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const Screen = SCREENS[DOOR_PATHS.find((path) => path === pathname) ?? "/login"];
  const [picked, setPicked] = useState<number>();
  const pick = useCallback((place: number | undefined) => setPicked((now) => (now === place ? undefined : place)), []);
  const close = useCallback(() => setPicked(undefined), []);
  const { host, form, picture, stir, leave } = useBox(picked, pick);
  const [leaving, setLeaving] = useState(false);
  const enter = (to: string) => {
    setLeaving(true);
    leave(() => navigate(to));
  };
  const pickStill = ({ target }: MouseEvent) => {
    if (picture !== "still") return;
    const card = (target as Element).closest<HTMLElement>(".still-card");
    pick(card ? Number(card.dataset.place) : undefined);
  };
  return (
    <section className="box-login" data-picture={picture} data-near={picked !== undefined}>
      <button type="button" className="btn box-look" onClick={() => setPicked(0)}>
        {t("Look at the cards")}
      </button>
      <div ref={host} className="box-picture" aria-hidden="true" onClick={pickStill}>
        <Still />
        {picked !== undefined && picture !== "live" && (
          <div className="still-near">
            <GrabCard pattern={cardAt(picked).pattern.join("")} />
          </div>
        )}
      </div>
      {picked !== undefined && <CardSheet place={picked} onNext={() => setPicked((picked + 1) % frameOf(isTall()).cards)} onClose={close} />}
      <div ref={form} className="account-paper" inert={leaving || picked !== undefined}>
        <Screen key={pathname} enter={enter} stir={stir} />
      </div>
    </section>
  );
};
