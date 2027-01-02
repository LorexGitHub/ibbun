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
import { entriesAt } from "./places.ts";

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
            {e.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </>
  );
};

const ACCOUNT: NavEntry = { label: "Account", path: "/account", place: "account", blurb: "Email, password and where you are logged in." };

export const AccountMenu = ({ learner, nav, onSignOut }: { learner: CurrentLearner; nav: NavEntry[]; onSignOut: () => void }) => {
  const { active: trying } = useTrial();
  const name = trying ? "Trying ibbun" : learner.email;
  const entries = entriesAt(nav, "account");
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="who" aria-label={`Account: ${name}`}>
        {name.charAt(0).toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={10} collisionPadding={8} className="paper menu zoom-in-100 zoom-out-100 w-64">
        <DropdownMenuLabel className="menu-email">{name}</DropdownMenuLabel>
        <Entries entries={trying ? entries : [ACCOUNT, ...entries]} />
        <Entries heading="Supervisor" entries={entriesAt(nav, "supervisor")} />
        <DropdownMenuSeparator />
        <DropdownMenuItem className="menu-item" onSelect={onSignOut}>
          {trying ? "End trial" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
