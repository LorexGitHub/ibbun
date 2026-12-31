# Licensing and Attribution

Decided in [#19](https://github.com/LorexGitHub/ibbun/issues/19). Terms follow [CONTEXT.md](../CONTEXT.md). Licence facts come from the research for [#8](https://github.com/LorexGitHub/ibbun/issues/8), [#11](https://github.com/LorexGitHub/ibbun/issues/11), [#21](https://github.com/LorexGitHub/ibbun/issues/21), [#24](https://github.com/LorexGitHub/ibbun/issues/24) and [#25](https://github.com/LorexGitHub/ibbun/issues/25).

ibbun is a showcase side project with no public release planned. The obligations below only start when the app is shown to people outside the team. We still build them from the start, so a deploy never needs a content purge or a retrofit. This is not legal advice (see [Public deploy](#public-deploy)).

## Rules

1. **Treated as commercial.** ibbun never uses NonCommercial content, even though it doesn't charge (#6). Adding payments later never forces removing content.
2. **Closed licence list.** Every record's Provenance holds one licence from [Approved licences](#approved-licences). Import and Content Approval reject anything else. Adding a licence needs its own issue.
3. **Provenance is internal; Attribution is shown.** Learners see the Attribution computed from Provenance, in the [three places](#where-attribution-appears) below and nowhere else.
4. **Computed, never typed.** A record's licence and Attribution come from its own source plus every input it was made from, transitively. Nobody writes a credit by hand.
5. **ShareAlike is contagious.** If any input is ShareAlike, the record is ShareAlike. A generation run counts every text placed in its prompt as an input. Everything with no ShareAlike input is **ibbun-owned**.
6. **ibbun-owned content is all rights reserved.** We don't spend effort enforcing that (purely generated text may not be protected at all). It just keeps options open.
7. **No added restrictions.** The terms of service say dataset-derived content stays under its own licence, and that ibbun claims no exclusive rights over it. Login and ordinary rate limits stay; they control access, not reuse.
8. **Monthly EDRDG refresh.** We take the cautious reading that ibbun is a "WWW dictionary server". JMdict and KANJIDIC2 are refreshed at least monthly (the schedule is in #23).

## Approved licences

| Licence | ShareAlike | Inline credit | Used by |
|---|---|---|---|
| EDRDG Licence (CC BY-SA 4.0 + extra terms) | yes | no (Settings instead) | JMdict, KANJIDIC2, KRADFILE, JmdictFurigana, JMnedict (a check only) |
| CC BY 2.0 FR | no | yes: author username, linked to the sentence | Tatoeba Sentences and `jpn_indices` |
| CC BY 4.0 | no | no | hanabira Grammar Points (link to hanabira.org required) |
| CC BY, version unstated | no | no | Jonathan Waller's Tanos lists ("credit my site", link back). Not the N1/N2 grammar-usage pages (Kanzen Master, #21) |
| CC0 | no | no | Any CC0 Tatoeba Sentences |
| ibbun-owned | no | no | Content written or generated with no ShareAlike input |

"Inline credit" belongs to the licence, so the code reads it from this table and never decides it per screen.

JMnedict is not imported. We choose the story names ourselves, and it only proves the reading of each Japanese one (`prompt/parts/check-names.ts` in `content-generation`). No entry or translation is copied, so the names are not a ShareAlike input. Credits still lists it.

### Excluded

NonCommercial or unclear terms, so never imported: Tae Kim's Guide (BY-NC-SA), CC BY-NC and Tatoeba-only audio, OJAD, BCCWJ, Wadoku and Kanjium pitch data (undisclosed origin).

## Where Attribution appears

1. **Settings.** The EDRDG acknowledgement, in EDRDG's sample wording, once in Settings, with a link to Credits. The [EDRDG licence](https://www.edrdg.org/edrdg/licence.html) asks a website for it on each screen only when the site is a dictionary or shows words from the files alone. Where they are mixed with other sources, as here, one general acknowledgement is enough.
2. **Credits page** (public, the `credits` slice). Every source with its licence, a link, and the version and date currently live: EDRDG (also JMnedict), Tatoeba, Waller/Tanos and hanabira (with the required link).
3. **Inline, where the licence needs it** (see the table). Inline credits appear on the answer and result side of a Review, in Library and in detail views. They **never appear on the prompt**, because a credit there distracts and gives nothing away.

## Software licences

The rules above are about content. Software has its own: the web app is a copy of the open source packages in it, and most of their licences ask for their copyright line and text to go with every copy.

- **One file, written by the production build.** `apps/web/src/licences.ts` writes `/licences.txt` with the name, version, licence and licence text of every package whose JavaScript or CSS is in the build. A new package appears in it by itself. Credits links to it as "Open source licences".
- **A package that ships no licence text fails the build.** Copy the text from the package's own repository to `apps/web/licences/<package name>.txt`.
- **Copied code.** The components in `apps/web/src/vendor/ui` come from shadcn (MIT). The `shadcn` entry in the file covers them. If you copy code from anywhere else, its notice must get into the file too.
- **Fonts** are loaded from Google Fonts and are not part of our build, so they need no notice. That changes if we ever host them ourselves.
- **Check.** `pnpm gate:licences` builds the web app and fails when the file is missing, or when three.js, shadcn or Tailwind is missing from it. CI runs it.

## Computing licence and Attribution

A record's inputs are the records it was made from: an override's target, an Example's Sentence, and the texts in a generation prompt.

- **Attribution** = the record's own credit plus the Attribution of every input. Example: an Example made from a Tatoeba Sentence credits the Sentence's author.
- **Licence:**
  - Imported and unchanged: the source's licence.
  - With any ShareAlike input: CC BY-SA 4.0.
  - Otherwise: ibbun-owned, still carrying its inputs' Attribution.
- When an input's credit changes (for example, a Tatoeba author change in a weekly refresh, #23), every dependent Attribution follows, because it is computed rather than copied.

## Monthly refresh

- The refresh schedule and circuit breaker belong to #23.
- **Staleness alarm:** if the live JMdict or KANJIDIC2 data is older than 31 days (for example, because an Import Run is held by the circuit breaker), the supervisor gets an alert in the Content Approval queue.
- The Credits page shows the live EDRDG version and date, which is the evidence that the rule is kept.

## Public deploy

No public release is planned. If ibbun is ever deployed publicly ([the AWS plan](adr/0015-serverless-on-aws.md)), a lawyer must review this policy first. Open points for that review:

- Does a study app count as an EDRDG "WWW dictionary server"?
- Is crediting Tatoeba authors on the answer side, but not on the prompt, "reasonable to the medium"?
- Does the "BY-SA text in the prompt" test for generated content go too far, or not far enough?
