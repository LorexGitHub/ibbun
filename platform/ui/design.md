# Design: ibbun

> The design is moving to karuta, one screen at a time ([ADR 0029](../../docs/adr/0029-karuta-visual-design.md)). This file describes Tide, for the screens that have not moved yet.

The locked system. Every screen shares it; change it on purpose. The reasoning is in [ADR 0014](../../docs/adr/0014-ma-visual-design.md) (type, buttons, logo, looks) and [ADR 0024](../../docs/adr/0024-tide-visual-design.md) (Tide: layout, navigation, motion), which supersedes Ma's layout.

## System
- Layout, navigation and motion are Tide (below). Type, buttons, the logo and the way looks work are kept from Ma ([ADR 0014](../../docs/adr/0014-ma-visual-design.md)): lots of room, Japanese editorial type.
- Four looks, each light and dark: Tatami (default), Indigo, Red felt, Snow. The Learner picks one in Settings. `src/looks.test.ts` fails when a text of any look drops below 4.5 to 1.

## Tide
- One sea behind the app. Each screen sets its level from its one number; screens without one hold still water.
- Three zones: the **sky** (read and type, ink), the **surface** (display type only, printed in ink and on-accent and clipped per frame), the **seabed** (actions and the dock, on-accent). Nothing interactive crosses the surface.
- The engine clamps the surface between sky content and seabed content: content wins over the number.
- Colour: `--p-bg` sky, `--p-accent` sea, `--p-on-accent` wet type, `--p-ink` dry type. No new tokens.
- Dock in the seabed, order 今 復 新 読 測 詰 辞 設; session screens hide it.
- Below 640px of height or 480px of width the sea is a fixed bottom band holding the seabed; the number moves into the sky as plain ink type, the sky scrolls on its own, and a session screen keeps one primary action in the band (`Screen`'s `secondary` moves into the sky; `useBand()` says which layout is on).
- No browser scrollbars: hide them and fade the edges.
- Motion: navigating eases the level, never cuts; a correct Review sends a swell along the surface, a miss does not; Cram holds still water (凪); under reduced motion the sea is flat and the level jumps. No glow, particles, orbs or rings.
- Kept from Ma: Shippori Mincho B1 and Instrument Sans, the buttons, the 文 seal, the looks and per-device storage of the choice.
- Prototype: `apps/web/src/tide.prototype.html` on `prototype/tide`.

## Karuta
The pieces for the screens that move first ([ADR 0029](../../docs/adr/0029-karuta-visual-design.md)). A screen opts in by standing inside `.karuta`, which takes the mat, card and lacquer colours of the Learner's look and gives every `--color-*` token a karuta value.

- `ReadingCard` holds a Sentence, upright, with `Gap` where the answer goes and `Filled` once it is there. `translation` is printed under it.
- `GrabCard` prints a Grammar Point's pattern in one to three columns. The pattern comes from the server (`patternOf` in `@ibbun/content-graph/pattern`), never the title, which can hold English. The type sizes itself to the card, for the longest pattern in the data.
- `Mat` lays out up to eight cards as buttons. A `null` keeps the place of a taken card. `raised` lifts one, `faceDown` turns the rest over and takes them out of the page for a screen reader. Without `onTake` nothing can be taken. The cards are tilted, dealt, turned and swept away with CSS 3D transforms on the buttons themselves; `--mat-tilt` sets the angle. Give a card a new `id` to deal it, and drop an `id` to sweep it away.
- `MatScreen` places heading, Sentence, mat, actions and what waits next, phone first. `typing` moves the actions right under the Sentence.
- `TableScreen` is the same tatami without a mat: content that scrolls, above a panel that always shows the main action. Learn uses it for its start page, lessons, story and Tally.
- `Rail` is the navigation: a rail on the left, a bar at the bottom on an upright phone. `link` takes the app's own link component. Leave it out during a session.
- `ReadingSheet` sets a whole text on paper, upright and read leftwards, or sideways. It turns the mouse wheel into reading on, keeps the place when it is turned, and calls `onEnd` once when the end is reached. `useUpright` remembers the choice, `centreInSheet` brings a word to the middle, and `SheetScreen` lays the sheet beside a panel of fixed size. Tappable parts inside it are `TextButton`, a `span role="button"`: a real button cannot break over two columns. `Switch` turns a setting on or off in the panel.
- `KarutaLayout` is the frame: a bar at the top, the screen, and the EDRDG footer. On a phone the screen fills the visible height and the footer is directly below it, one scroll away. `dock` takes the `Rail`. `apps/web` uses it for Today and for every screen of a nav entry with `look: "karuta"`.
- `useHome` is how a widget on Today talks to the app: `resting` is true until the Learner starts, `beside` holds what other slices offer next, `begin(path)` turns Today into the session at that path, and `waiting({ path: count })` reports counts for the title and the rail. Outside Today it does nothing.
- `Doors` and `usePassage` are the paper doors between places: they shut, the screen changes behind them, they open. The app decides what counts as another place.
- Text stands on the mat in `--color-ink`, on a card in `--karuta-on-card` and on lacquer in `--karuta-on-lacquer`. Never mix them: on Red felt the ink of the mat is cream.
- `useFit` makes type smaller, down to 15px, until it fits its box. `ReadingCard` uses it, so a long Sentence is never cut.

## Colour
[`src/palettes.css`](src/palettes.css) sets five roles per look and mode on `<html data-palette data-mode>`:

| Role | What it is |
| --- | --- |
| `--p-bg` | The page |
| `--p-ink` | Text and lines |
| `--p-accent` | The one strong colour: the primary button, the seal, links, focus, the path so far |
| `--p-on-accent` | Text on the accent |
| `--p-quiet` | Unreached dots and quiet edges |

Each look also sets the karuta roles `--karuta-*`: mat, ink, card, on-card, edge, gold, lacquer, on-lacquer, act, on-act and miss.

[`src/tokens.css`](src/tokens.css) derives every `--color-*` token from those five (paper steps, card, ink steps, rule, accent and its deep and ink). **Screens use the `--color-*` tokens, never a fixed colour,** so they follow every look in both modes. Growth (`--color-mint*`) and a wrong answer (`--color-error`) keep their hue in every look, because they carry meaning.

The theme module ([`src/theme.tsx`](src/theme.tsx)) owns the choice: `applyTheme()` runs before the first render, `ThemePicker` is the Settings control, and "Match my device" follows `prefers-color-scheme` live. The choice is saved per device in `localStorage` under `ibbun.theme`.

## Type
- Shippori Mincho B1 (`--font-display`, `--font-jp`) for headings, big numbers and anything Japanese (`lang="ja"` or `.jp`).
- Instrument Sans (`--font-body`) for everything else. Small caps labels use `.caps`.
- Furigana is `<ruby>` with `<rt>` at half size in `--color-ink-2`. Whether readings show is the furigana rule in `progress`; the kit only draws.

## Controls
- Buttons are pills (`.btn`). `btn--primary` fills with the accent and casts a soft accent shadow; one per screen. The default is a hairline outline. `btn--loud` is an accent outline.
- Inputs: 50px, `--radius-input` 12px, a hairline border, the accent focus ring. Answers in Japanese use `KanaInput`.
- Cards are quiet: a lifted surface with a hairline, `--radius-card` 20px.
- A result, an empty place or a failed load is a `State`, never text in a bare card: centred under the screen's heading, one large faint mark (the place's glyph, or a result's `score` in ink), a caps label, the heading, one line of fact, a muted note, and the actions with one accent pill. `onRetry` makes it a failed load: an alert labelled "Not loaded" with **Try again**. `inline` is the same rhythm inside a section (an empty list), left-aligned and without the mark.

## Frame and wayfinding
- `Layout`: the one sea behind everything (an `svg.tide-sea`, hidden from assistive technology), a quiet top line in the sky with the seal alone as the way home (its accessible name is "ibbun"; there is no wordmark), what the app puts beside it (`nav`: the five levels, or a session's name), an aside (the Where to? field, account), the screen, and in the seabed (`.app-dock`) the dock and the EDRDG footer. The sea lives in `Layout`, so it outlives every screen.
- The engine is [`src/sea.ts`](src/sea.ts) (pure: the level, the clamp, easing, swells, the wave and clip shapes) run once a frame by [`src/tide.tsx`](src/tide.tsx). A screen takes up the zones with `<Screen water sky surface seabed />`: `water` is `{ low, high, at }` for a screen with a number, or `{ still }` (`STILL` when in doubt). `useWater` sets the water without the zones; `useSwell()` returns the swell a correct answer sends. A screen that has not taken up the zones scrolls on dry land above the seabed and counts as sky.
- The engine reads the page by attribute: `data-tide="sky"` content pushes the surface down, `data-tide="seabed"` content pulls it up. Display type on the surface is in `.tide-dry` and `.tide-wet`, clipped each frame; `--tide-y` on `<html>` is the surface near the left edge, for type that rides it.
- Scrolling: every browser scrollbar is hidden (`tide.css`); a scrolling area adds `.tide-scroll`, which fades its top and bottom edges.
- `SessionCountSlot` and `SessionCount`: a session screen renders `<SessionCount at={2} of={5} />` anywhere and the frame's header shows "2 / 5" where the slot is. Without a slot it shows in place.
- The dock is for logged-in Learners only. It is printed on the sea in on-accent, one glyph per place in the order 今 復 新 読 測 詰 辞 設 (`DOCK`, `inDockOrder`), the name above on hover and focus, a line under the current one. A slice joins it through its nav entry's `glyph`; a glyph outside `DOCK` stays off it.
- A session screen hides the dock and shows its glyph and name with "Done for now".
- Any screen can open the ⌘K menu with `openGoTo()` from `@ibbun/ui`.

## Logo
文 in four strokes on an accent seal (`Mark`), rounded like a name stamp. It takes the current look. [`assets/icon.svg`](../../assets/icon.svg) and the favicon are the Ai seal (`#284cac`).

## Base components
- shadcn (radix base) and the Magic UI parts live in `apps/web/src/vendor/ui`, generated by the CLI and kept out of the duplication gate as vendored code. `apps/web/src/index.css` maps shadcn's variables onto the kit's tokens, with its own 12px radius. Tailwind's preflight is left out; the kit's element rules sit in `@layer base` so utilities can override them.
- Menus and dialogs never scale in (`zoom-in-100 zoom-out-100`). Lucide icons shadcn draws are hidden where the design uses glyphs.
- Toasts: sonner. Changing numbers: NumberFlow. The command menu: cmdk. The dock is the kit's own, printed on the sea. Entrance motion: Magic UI's Blur Fade, cut down, under `MotionConfig reducedMotion="user"`.

## Attribution
- `Layout` renders the EDRDG footer on every screen ([licensing.md](../../docs/licensing.md#where-attribution-appears)).
- `Attribution` renders a record's inline credits. Slices show it on the answer and result side, in Browse and in detail views, and never on a prompt.

## Motion
Brisk and small: `--ease-snap` for movement, a 1–2px lift on hover. A theme change applies at once, with no colour fade, so nothing starts in the wrong colours. Under reduced motion everything ends at once.
