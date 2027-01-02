import type { NavEntry } from "@ibbun/slice";
import { buttonClass, useTrial } from "@ibbun/ui";
import { Link, useNavigate } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/vendor/ui/dropdown-menu";
import { atDoor, entriesAt, namesOf, type Who } from "./places.ts";
import { t } from "./words.ts";

const Entries = ({ heading, entries }: { heading?: string; entries: NavEntry[] }) => {
  const navigate = useNavigate();
  if (entries.length === 0) return null;
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        {heading && <DropdownMenuLabel className="menu-heading">{heading}</DropdownMenuLabel>}
        {entries.map((e) => (
          <DropdownMenuItem key={e.path} className="menu-item" onSelect={() => navigate(e.path)}>
            {namesOf(e).label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </>
  );
};

export const AccountMenu = ({ at, who, nav, onSignOut }: { at: string; who: Who; nav: NavEntry[]; onSignOut: () => void }) => {
  const { active: trying } = useTrial();
  if (who.state === "loading") return <span className="who" aria-hidden />;
  if (who.state === "out")
    return atDoor(at, who) ? null : (
      <Link className={buttonClass()} to="/login">
        {t("Log in")}
      </Link>
    );
  const name = trying ? t("Trying ibbun") : who.learner.email;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="who" aria-label={t("Account: {name}", { name })}>
        {name.charAt(0).toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} className="paper menu zoom-in-100 zoom-out-100 w-64">
        <DropdownMenuLabel className="menu-email">{name}</DropdownMenuLabel>
        <Entries entries={entriesAt(nav, "account")} />
        <Entries heading={t("Supervisor")} entries={entriesAt(nav, "supervisor")} />
        <DropdownMenuSeparator />
        <DropdownMenuItem className="menu-item" onSelect={onSignOut}>
          {trying ? t("End trial") : t("Log out")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
