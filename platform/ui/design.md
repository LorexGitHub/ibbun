# Design: ibbun

The one system every screen shares; change it on purpose. The reasoning is in [ADR 0029](../../docs/adr/0029-karuta-visual-design.md): a Sentence is a reading card, a Grammar Point is a grab card, and both lie on a mat. Type, buttons and the logo come from [ADR 0014](../../docs/adr/0014-ma-visual-design.md).

## System
- Four looks, each light and dark: Tatami (default), Indigo, Red felt, Snow. The Learner picks one in Settings, and it changes colours, never the material. `src/looks.test.ts` fails when a text of any look drops below 4.5 to 1.

## Karuta
Everything stands inside `.karuta`, which `Layout` sets: it takes the mat, card and lacquer colours of the Learner's look and gives every `--color-*` token a karuta value.

- `ReadingCard` holds a Sentence, upright, with `Gap` where the answer goes and `Filled` once it is there. `translation` is printed under it.
- `GrabCard` prints a Grammar Point's pattern in one to three columns. The pattern comes from the server (`patternOf` in `@ibbun/content-graph/pattern`), never the title, which can hold English. The type sizes itself to the card, for the longest pattern in the data.
- `Mat` lays out up to eight cards as buttons. A `null` keeps the place of a taken card. `raised` lifts one, `faceDown` turns the rest over and takes them out of the page for a screen reader. Without `onTake` nothing can be taken. The cards are tilted, dealt, turned and swept away with CSS 3D transforms on the buttons themselves; `--mat-tilt` sets the angle. Give a card a new `id` to deal it, and drop an `id` to sweep it away.
- `MatScreen` places heading, Sentence, mat, actions and what waits next, phone first. `typing` moves the actions right under the Sentence.
- `TableScreen` is the same tatami without a mat: content that scrolls, above a panel that always shows the main action. Learn uses it for its start page, lessons, story and Tally.
- `Rail` is the navigation: a rail on the left, a bar at the bottom on an upright phone. `link` takes the app's own link component. Leave it out during a session.
- `ReadingSheet` sets a whole text on paper, upright and read leftwards, or sideways. It turns the mouse wheel into reading on, keeps the place when it is turned, and calls `onEnd` once when the end is reached. `useUpright` remembers the choice, `centreInSheet` brings a word to the middle, and `SheetScreen` lays the sheet beside a panel of fixed size. Tappable parts inside it are `TextButton`, a `span role="button"`: a real button cannot break over two columns. `Switch` turns a setting on or off in the panel.
- `Layout` is the frame: a bar at the top, the screen, and the EDRDG footer. On a phone the screen fills the visible height and the footer is directly below it, one scroll away. `dock` takes the `Rail`. `shut` shuts the paper doors over the screen.
- `useHome` is how a widget on Today talks to the app: `resting` is true until the Learner starts, `beside` holds what other slices offer next, `begin(path)` turns Today into the session at that path, and `waiting({ path: count })` reports counts for the title and the rail. Outside Today it does nothing.
- `Doors` and `usePassage` are the paper doors between places: they shut, the screen changes behind them, they open. The app decides what counts as another place.
- Text stands on the mat in `--color-ink`, on a card in `--karuta-on-card` and on lacquer in `--karuta-on-lacquer`. Never mix them: on Red felt the ink of the mat is cream.
- `.paper` is a sheet of card stock: put it on a panel, a menu or a dialog, and every `--color-*` token inside it is one that reads on paper. It works outside `.karuta` too, so popovers carry it.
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

[`src/tokens.css`](src/tokens.css) derives every `--color-*` token from those five (paper steps, card, ink steps, rule, accent and its ink). **Screens use the `--color-*` tokens, never a fixed colour,** so they follow every look in both modes. A wrong answer (`--color-error`) keeps its hue in every look, because it carries meaning.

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
- The bar has the seal as the way home (its accessible name is "ibbun"), the title or the session's name and count, and **Log in** for a visitor. With nothing in it the bar takes no room.
- No browser scrollbar shows (`kit.css`), and text must fit its card.
- `SessionCountSlot` and `SessionCount`: a session screen renders `<SessionCount at={2} of={5} />` anywhere and the frame's header shows "2 / 5" where the slot is. Without a slot it shows in place.
- The rail is for logged-in Learners only and has Today, Learn, Read and Cards, and ends with the account button: at the bottom left, or at the right of the bar of places on an upright phone. A session screen hides it and shows its name with **Done**.

## Logo
A taken grab card (`Mark`): 文 handwritten in Klee One on paper with a green edge, tilted on dark lacquer. Its colours are fixed, so it looks the same in every look and mode. [`assets/icon.svg`](../../assets/icon.svg), the favicon and `Mark` are one drawing; `mark.test.tsx` fails when they differ.

## Base components
- shadcn (radix base) and the Magic UI parts live in `apps/web/src/vendor/ui`, generated by the CLI and kept out of the duplication gate as vendored code. `apps/web/src/index.css` maps shadcn's variables onto the kit's tokens, with its own 12px radius. Tailwind's preflight is left out; the kit's element rules sit in `@layer base` so utilities can override them.
- Menus and dialogs never scale in (`zoom-in-100 zoom-out-100`). Lucide icons shadcn draws are hidden where the design uses glyphs.
- Toasts: sonner. Changing numbers: NumberFlow. Entrance motion: Magic UI's Blur Fade, cut down, under `MotionConfig reducedMotion="user"`.

## Attribution
- `Layout` renders the EDRDG footer on every screen ([licensing.md](../../docs/licensing.md#where-attribution-appears)).
- `Attribution` renders a record's inline credits. Slices show it on the answer and result side, in Browse and in detail views, and never on a prompt.

## Motion
Brisk and small: `--ease-snap` for movement, a 1–2px lift on hover. A theme change applies at once, with no colour fade, so nothing starts in the wrong colours. Under reduced motion everything ends at once.
