# ADR 0024: Tide, one sea behind the whole app

- Status: Superseded by [ADR 0029](0029-karuta-visual-design.md), and still in force for screens not yet moved
- Date: 2026-11-30
- Supersedes: [ADR 0014](0014-ma-visual-design.md) (layout, navigation and motion; Ma's type, buttons, logo and five looks stay)

## Context

Ma (ADR 0014) gave each screen one calm focus, but every screen looked the same: a number, a sentence, a button. For the pivot to Grammar Points and the texts that use them ([map #319](https://github.com/LorexGitHub/ibbun/issues/319)), twelve directions were prototyped on Today (`slices/dashboard/web/today.prototype.html`) and the Learner picked **Tide**. Tide was then carried across all thirteen screens in `apps/web/src/tide.prototype.html` on the `prototype/tide` branch, whose first screen, *How Tide spreads*, is the full write-up. Its open questions were settled in [Tide's open questions](https://github.com/LorexGitHub/ibbun/issues/327#issuecomment-7281647312), and Placement for Grammar Points in [#328](https://github.com/LorexGitHub/ibbun/issues/328).

## Decision

**The rule.** One sea sits behind the whole app and lives across navigation. Each screen sets its level from the one number that screen is about (Today: Reviews due; Reviews: Reviews left; Learn: items met in this batch; Placement: points ticked as Known; Reading: where you are in the text). A screen with no such number (Cram, Settings, Library, Log in) holds still water at a fixed level.

**Three zones.**

- **Sky**: what you read and type. Always dry, printed in ink.
- **Surface**: display type only, such as Today's number or Learn's glyph. It is printed twice, in ink and in on-accent, and each copy is clipped to its side of the wave every frame, so a number can be half under water.
- **Seabed**: actions and the dock. Always under water, printed in on-accent.

Nothing you can click or type into ever crosses the surface.

**The clamp.** Each screen sets a low tide and a high tide. The sky ends at high tide and the seabed starts at low tide, and the engine clamps the surface between the sky's content and the seabed's content. A long answer pushes the water up instead of ending on dry land: content always wins over the number.

**Motion.**

- The sea is one object for the app. Navigating eases the level to the new screen's value; it never cuts.
- Progress moves it. A correct Review sends a swell along the surface; a miss does not.
- Cram runs on still water (凪), because nothing there changes Mastery.
- Under reduced motion the sea is flat and the level jumps.
- No glow, particles, orbs or rings, no small-caps labels, no em dashes on screen.

**Colour.** The six palette roles in `platform/ui/src/palettes.css` map one to one: `--p-bg` is the sky, `--p-accent` the sea, `--p-on-accent` wet type, `--p-ink` dry type. The back wave is the accent mixed half into the background. No new tokens; all five looks work in light and dark.

**Library** follows the normal zone rule: search, results and the item page in the sky, the item's action and the dock in the seabed, at a fixed low tide. The flipped zones in the prototype are dropped.

**The dock** stays in the seabed on every screen that is not a session. Session screens (Reviews, Learn, Placement, Cram, and Reading while a text is open) hide it and offer "Done for now", as under Ma. The order is **今 復 新 読 測 詰 辞 設**: Today, Reviews, Learn, Reading, Placement, Cram, Library, Settings. 聞 goes with Listening ([ADR 0019](0019-grammar-points-are-the-only-study-item.md)); 読 sits right after Learn because the main flow is learn, then read.

**Short windows and phones.** The sea becomes a **fixed band at the bottom** when the viewport is shorter than 640px **or narrower than 480px** (phone portrait). The band holds only the seabed (actions and the dock) at a fixed height. The screen's number moves into the sky as plain ink type, printed once, and the wave still animates along the band's top edge. The sky scrolls on its own. The clamp still holds: no content sits behind the band. On a phone a session screen keeps one primary action in the band and moves the rest into the sky, so a long list such as Placement's ledger shows several rows, not one and a half.

**Scrolling.** No browser scrollbars anywhere. Scrolling regions hide them and fade their edges instead.

**Kept from Ma.** Shippori Mincho B1 and Instrument Sans, "ink and rule" buttons, the 文 seal, the five looks with Light, Dark and Match my device, and per-device storage of the choice.

## Alternatives considered

- **Keep Ma.** Calm, but every screen looked alike and nothing showed progress as it happened.
- **The other eleven directions** in `today.prototype.html`. Tide was the one the Learner picked; the rest were judged on Today only.
- **Library with flipped zones** (deep water over results). It broke the one rule that the sky is where you read and type, for the one screen that no longer needs to feel full once it lists only Grammar Points.
- **Dock in the sky.** It would put navigation in the reading zone and make the sky's content push the clamp.
- **Shrink the zones proportionally on small screens.** At 390×844 that left about 1.5 rows of a list visible; the bottom band gives the sky the height.

## Consequences

- A new core module: the sea engine and the zoned screen shell in `platform/ui`. It needs its own build issue (AGENTS.md), and every screen then adopts the shell in its own slice issue.
- `Layout`'s faint background kanji and the frosted dock (`--p-glass`) go; the dock is printed on the sea.
- Placement becomes a list of Grammar Points (pattern, meaning, example) with a bulk "I know all of these", per #328.
- Not yet settled: whether text surfacing out of the water reads well for a ten-minute story ([Reading as the central screen in Tide](https://github.com/LorexGitHub/ibbun/issues/329)). Reading may hold the sea low while a text is open.
- Not verified on real devices: touch, a real Japanese IME, and the band layout on phones.
