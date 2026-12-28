import type { NavEntry } from "@ibbun/slice";
import { useTrial } from "@ibbun/ui";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/vendor/ui/command";
import { Kbd } from "@/vendor/ui/kbd";
import { doorPath, groups, levelPath, LEVELS, type Level, type Who } from "./places.ts";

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
    Where to?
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

const LevelPane = ({ level, onPick }: { level?: Level; onPick: (level?: Level) => void }) => (
  <div role="radiogroup" aria-label="Level" className="cmd-levels">
    <button type="button" role="radio" aria-checked={!level} className="cmd-level" onClick={() => onPick()}>
      All
    </button>
    {LEVELS.map((l) => (
      <button key={l.name} type="button" role="radio" aria-checked={l === level} className="cmd-level" onClick={() => onPick(l)}>
        <span className="jp" lang="ja" aria-hidden>
          {l.numeral}
        </span>
        {l.name}
      </button>
    ))}
  </div>
);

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
  const exit = useTrial().active ? "End trial" : "Log out";
  const [level, setLevel] = useState<Level>();
  const change = (next: boolean) => {
    setLevel(undefined);
    onOpenChange(next);
  };
  const run = (act: () => void) => () => {
    change(false);
    act();
  };
  return (
    <CommandDialog
      open={open}
      onOpenChange={change}
      title="Where to?"
      description="Jump to any screen in ibbun, for every level or for one."
      className="paper cmd zoom-in-100 zoom-out-100 sm:max-w-3xl"
    >
      <Command filter={matchScore} className="cmd-doors">
        <CommandInput placeholder="A place, or a word like “story”" />
        <CommandList className="max-h-[min(56dvh,28rem)]">
          <CommandEmpty>Nothing goes by that name.</CommandEmpty>
          {level && (
            <CommandGroup heading={level.name}>
              <CommandItem value={`${level.name} level page`} onSelect={run(() => navigate(levelPath(level)))}>
                <span className="cmd-glyph jp" lang="ja" aria-hidden>
                  {level.numeral}
                </span>
                <span className="cmd-text">
                  {level.name} level page
                  <small>How far you are in {level.name}, and its doors.</small>
                </span>
              </CommandItem>
            </CommandGroup>
          )}
          {groups(nav).map((g) => (
            <CommandGroup key={g.place} heading={g.heading}>
              {g.entries.map((entry) => (
                <CommandItem key={entry.path} value={entry.label} keywords={[entry.blurb]} onSelect={run(() => navigate(doorPath(entry, level)))}>
                  <Glyph entry={entry} />
                  <span className="cmd-text">
                    {entry.label}
                    <small>{entry.blurb}</small>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          <CommandGroup heading="You">
            {who.state === "in" ? (
              <CommandItem value={exit} onSelect={run(onSignOut)}>
                {exit}
              </CommandItem>
            ) : (
              <>
                <CommandItem value="Log in" onSelect={run(() => navigate("/login"))}>
                  Log in
                </CommandItem>
                <CommandItem value="Sign up" onSelect={run(() => navigate("/signup"))}>
                  Sign up
                </CommandItem>
              </>
            )}
          </CommandGroup>
        </CommandList>
      </Command>
      {who.state === "in" && <LevelPane level={level} onPick={setLevel} />}
    </CommandDialog>
  );
};
