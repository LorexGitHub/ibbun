import type { NavEntry } from "@ibbun/slice";
import { useTrial } from "@ibbun/ui";
import { useEffect } from "react";
import { useNavigate } from "react-router";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/vendor/ui/command";
import { Kbd } from "@/vendor/ui/kbd";
import { groups, namesOf, type Who } from "./places.ts";
import { t } from "./words.ts";

const onMac = () => typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.userAgent);

export const matchScore = (value: string, search: string, keywords: string[] = []) => {
  const q = search.trim().toLowerCase();
  if (!q || value.toLowerCase().includes(q)) return 1;
  const words = keywords.join(" ").toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return words.some((w) => w.startsWith(q)) ? 0.5 : 0;
};

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export const useCommandKey = (open: (() => void) | undefined) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const chord = e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey);
      if (!chord && !(e.key === "/" && !typing(e.target))) return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
};

export const CommandTrigger = ({ onOpen }: { onOpen: () => void }) => (
  <button type="button" className="where-to" onClick={onOpen} aria-keyshortcuts="Control+K Meta+K">
    {t("Where to?")}
    <Kbd className="go-to-key">{onMac() ? "⌘K" : "Ctrl K"}</Kbd>
  </button>
);

const Glyph = ({ entry }: { entry: NavEntry }) => {
  const { glyph = entry.label[0] } = entry;
  return (
    <span className="cmd-glyph jp" lang="ja" aria-hidden>
      {glyph}
    </span>
  );
};

export const CommandMenu = ({
  open,
  onOpenChange,
  nav,
  who,
  onSignOut,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nav: NavEntry[];
  who: Who;
  onSignOut: () => void;
}) => {
  const navigate = useNavigate();
  const exit = useTrial().active ? t("End trial") : t("Log out");
  const run = (act: () => void) => () => {
    onOpenChange(false);
    act();
  };
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("Where to?")}
      description={t("Jump to any screen in ibbun.")}
      className="paper cmd zoom-in-100 zoom-out-100 sm:max-w-2xl"
    >
      <Command filter={matchScore} className="cmd-doors">
        <CommandInput placeholder={t("A place, or a word like “story”")} />
        <CommandList className="max-h-[min(56dvh,28rem)]">
          <CommandEmpty>{t("Nothing goes by that name.")}</CommandEmpty>
          {groups(nav).map((g) => (
            <CommandGroup key={g.place} heading={g.heading}>
              {g.entries.map((entry) => ({ entry, ...namesOf(entry) })).map(({ entry, label, blurb }) => (
                <CommandItem key={entry.path} value={label} keywords={[blurb, entry.label, entry.blurb]} onSelect={run(() => navigate(entry.path))}>
                  <Glyph entry={entry} />
                  <span className="cmd-text">
                    {label}
                    <small>{blurb}</small>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          <CommandGroup heading={t("You")}>
            {who.state === "in" ? (
              <CommandItem value={exit} onSelect={run(onSignOut)}>
                {exit}
              </CommandItem>
            ) : (
              <>
                <CommandItem value={t("Log in")} onSelect={run(() => navigate("/login"))}>
                  {t("Log in")}
                </CommandItem>
                <CommandItem value={t("Sign up")} onSelect={run(() => navigate("/signup"))}>
                  {t("Sign up")}
                </CommandItem>
              </>
            )}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
};
