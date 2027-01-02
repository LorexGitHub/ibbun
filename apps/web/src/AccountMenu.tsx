import type { CurrentLearner } from "@ibbun/learner/client";
import type { NavEntry } from "@ibbun/slice";
import { useTrial } from "@ibbun/ui";
import { useNavigate } from "react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/vendor/ui/dropdown-menu";
import { entriesAt, nameOf } from "./places.ts";
import { t } from "./words.ts";

const Entries = ({ heading, entries }: { heading?: string; entries: Pick<NavEntry, "label" | "path" | "ja">[] }) => {
  const navigate = useNavigate();
  if (entries.length === 0) return null;
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        {heading && <DropdownMenuLabel className="menu-heading">{heading}</DropdownMenuLabel>}
        {entries.map((e) => (
          <DropdownMenuItem key={e.path} className="menu-item" onSelect={() => navigate(e.path)}>
            {nameOf(e)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </>
  );
};

export const AccountMenu = ({ learner, nav, onSignOut }: { learner: CurrentLearner; nav: NavEntry[]; onSignOut: () => void }) => {
  const { active: trying } = useTrial();
  const name = trying ? t("Trying ibbun") : learner.email;
  const entries = entriesAt(nav, "account");
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="who" aria-label={t("Account: {name}", { name })}>
        {name.charAt(0).toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={10} collisionPadding={8} className="paper menu zoom-in-100 zoom-out-100 w-64">
        <DropdownMenuLabel className="menu-email">{name}</DropdownMenuLabel>
        <Entries entries={trying ? entries : [{ label: t("Account"), path: "/account" }, ...entries]} />
        <Entries heading={t("Supervisor")} entries={entriesAt(nav, "supervisor")} />
        <DropdownMenuSeparator />
        <DropdownMenuItem className="menu-item" onSelect={onSignOut}>
          {trying ? t("End trial") : t("Log out")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
