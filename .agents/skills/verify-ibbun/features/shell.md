# App shell

The shell is the web app every slice mounts into: the slice routes, a home screen built from widgets slices register, and the wayfinding. Each slice's nav entry names a `place` (`home`, `study`, `practice`, `library`, `account`, `supervisor`), a one-line `blurb`, an optional `glyph` and `rank`, and whether it is a `session`. `apps/web/src/places.ts` turns those into the dock, the account menu, the ⌘K menu and the welcome's map. The frame is Tide ([ADR 0024](../../../../docs/adr/0024-tide-visual-design.md)): one sea behind the app, drawn by the kit's `Layout` (`platform/ui/src/sea.ts`, `tide.tsx`, `tide.css`), with the five palettes kept from Ma ([ADR 0014](../../../../docs/adr/0014-ma-visual-design.md)), each light and dark, picked in Settings → Look. The API answers a health check, and the web app proxies `/api` to it.

## Sub-features

- `shell-home` renders the layout at `/`.
- `shell-fallback` renders the home screen for any unknown route.
- `shell-dock` is the `navigation` landmark "Main", printed on the sea in the seabed (`.app-dock`, on-accent, no card or glass), shown only to a logged-in Learner outside a session: one glyph link per place in the order 今 Today, 復 Reviews, 新 Learn, 読 Reading, 測 Placement, 詰 Cram, 辞 Library, 設 Settings, each named by `aria-label`, the name shown on hover and focus, `aria-current="page"` on the current one. Listening (聞) is not in it.
- `shell-sea` is the one sea behind the app (`svg.tide-sea`, `aria-hidden`): a front wave in the accent and a back wave of the accent half into the page, which keeps living across navigation. A screen with no number holds still water low on the stage; the surface never covers the top line or a screen's content (`data-tide="sky"`) and never uncovers the dock, the footer or a screen's actions (`data-tide="seabed"`). Under reduced motion the sea is flat and the level jumps. `--tide-y` on `<html>` follows the surface.
- `shell-zones`: a screen that takes up Tide's zones renders the kit's `<Screen water sky surface seabed />` (`.tide-screen`). Its sky (`.tide-sky`) is in ink, its seabed (`.tide-seabed`) in on-accent with the primary action a block of on-accent, and its display type is printed twice, `.tide-surface.tide-dry` (read out) and `.tide-surface.tide-wet` (`inert`, `aria-hidden`), each with a `clip-path` polygon that follows the wave every frame. Neither copy takes the pointer. No screen has taken them up yet; each adopts them in its own issue.
- `shell-band`: below 640px of height or below 480px of width (`BAND_QUERY` in `sea.ts`, repeated in `tide.css`) the sea is a fixed band at the bottom, `--tide-band` (10rem) high, under a stage that ends where the band starts, so no content sits behind it. The surface is drawn on the band's top edge and the waves still move. The footer and the dock are inside the band. A screen that takes up the zones (`<Screen>`) prints its number once, as plain ink type at the top of its sky (`.tide-number`, no `.tide-surface` copies); its `seabed` stays in the band and its `secondary` actions move into the sky (`.tide-more`); the sky scrolls on its own and fades at its edges. `useBand()` follows the window as it resizes or turns. Covered by `e2e/tide-band.spec.ts` at 390×844 and 844×390; no screen has taken up the zones yet, so the number and the one primary action are covered by unit tests only.
- `shell-scroll`: no browser scrollbar anywhere; a screen that has not taken up Tide's zones scrolls inside `main` (`.tide-scroll`), above the seabed, and fades at its top and bottom edges.
- `shell-top` is the quiet top line: the 文 seal alone on the left, a link named "ibbun" to `/`; the wide **Where to?** field (⌘K or Ctrl K) and the account button on the right. Logged out, the account button is a **Log in** pill.
- `shell-levels` is the `navigation` landmark "Levels" beside the seal, shown only to a logged-in Learner outside a session: N5, N4, N3, N2 and N1, each a link to `/level/n5` … `/level/n1`, with `aria-current="page"` on the level the Learner is on.
- `shell-account-menu` opens from the initial in the top line: the email, Settings, the Supervisor screens (Approval, Import) for a Supervisor only, and **Log out**, which shows a toast.
- `shell-command-menu` opens on ⌘K, Ctrl K or `/` (not while typing). It has two panes. The right one lists every place the Learner can reach, grouped, and filters by label and blurb ("kanji" finds Learn, Placement and Library). The left one, for a logged-in Learner, is the `radiogroup` "Level": All, N5, N4, N3, N2, N1. With a level chosen, a first option "N3 level page" goes to `/level/n3`, and the Study and Practice doors open for that level (`/reviews?level=n3`); Library and Account doors do not change. The level is not remembered: the menu opens on All.
- `shell-level-filter` is the `navigation` landmark "Level filter" (the kit's `LevelFilter`): All, N5, N4, N3, N2, N1, with `aria-current="true"` on the active one. It stands in the top line of a Study or Practice door whose address carries `?level=`, in place of "Levels", and beside the session name in a session. Clicking a level rewrites `?level=` in place, **All** removes it and "Levels" returns. It is never stored: leaving the screen drops it.
- `shell-session` hides the dock, and replaces the levels with the session's glyph and name, and the field and account button with a **Done for now** button to `/`, on a session screen (Reviews, Learn, Cram, Placement). A session screen that renders `SessionCount` shows how far it is, as "2 / 5", after the name (`#session-count`). A logged-out visitor on a session screen goes to `/login?next=<that address>`, and logging in returns there (only to a path of this app).
- `shell-welcome`: logged out, `/` shows whatever a slice registered in the `welcome` slot (the account slice puts its sign-up split there, see [account.md](account.md)) and Study, Practice and Library under "What's inside". With no such widget the shell shows its own line with **Sign up** and **Log in**.
- `shell-theme` applies the saved look before the first paint: `<html>` carries `data-palette` and `data-mode`, read from `localStorage` key `ibbun.theme`; "Match my device" follows `prefers-color-scheme`.
- `shell-health` answers `GET /api/health` with `{"ok":true}`, directly and through the web proxy.
- `shell-lambda` is the same API as a Lambda function (`apps/api/src/lambda.ts`, Hono's `aws-lambda` adapter), for the stack's CloudFront and function URL. It serves every request on `APP_URL`'s origin whatever host reached it, takes the viewer's IP only from `cloudfront-viewer-address`, and reads the parameters under `SSM_PARAMETER_PATH` (such as `AUTH_SECRET`) from SSM once per cold start. Locally it runs under the Lambda Runtime Interface Emulator, with `apps/api/lambda-url-proxy.mjs` standing in for the function URL.
- `shell-karuta`: a session whose nav entry has `look: "karuta"` stands in the kit's `KarutaLayout` in place of the Tide frame (ADR 0029): no sea, a bar with the session's name, its count and **Done for now**, and the EDRDG footer. Only Reviews has it so far ([reviews.md](reviews.md)). Everything else above still describes Tide, so moving between Reviews and another screen looks uneven for now.

## How to get to it (user POV)

- Open `http://localhost:5173/`.
- Open any path no slice registers, such as `http://localhost:5173/nowhere`.
- Press Ctrl K anywhere, or click **Where to?**.
- Click the initial at the right of the top line.
- Hover any glyph in the dock to see its name.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`.

- **Home.** Logged in as the Learner, open `/`. Run `verify.sh shot / shell/home`. `home.aria.txt` contains the `navigation` landmarks "Levels" and "Main", and a link "ibbun". No text "ibbun" shows in the top line.
- **Levels.** Click **N3** in the top line. The URL is `/level/n3` and the N3 link is current. There is no `.app-kanji` on any screen.
- **Sea.** Open `/`, then `/browse`. `document.querySelectorAll("svg.tide-sea").length` is 1 on both, and it is the same node after the client-side navigation. The page has no scrollbar; `main` scrolls and its last line fades out above the water. Shoot `/` in Shu light, Ai dark and Shiro / Kuro dark (`verify.sh shot / shell/sea-<look>`): the sea is the look's accent, the footer and dock read in on-accent on it, and no text of the screen sits under the water. With `reducedMotion: "reduce"` the `.tide-front` path's y values are all equal.
- **Band.** Open `/` at 390×844 and again at 844×390 (`verify.sh shot / shell/band-phone`, `shell/band-landscape`). The sea is a block at the bottom with the wave along its top edge, the footer reads in on-accent inside it, the stage above it scrolls and fades, and no text sits under the water. Logged in, the dock is inside the band. Widen the window to 1280×800: the sea is the full-height sea again. Run `pnpm exec playwright test e2e/tide-band.spec.ts --project=anonymous`.
- **Fallback.** Open `/nowhere`. Run `verify.sh shot /nowhere shell/fallback`. The page renders the same layout as Home, with no error.
- **Health.** Run `curl -s http://localhost:5173/api/health` and `curl -s http://localhost:3000/api/health`. Both print `{"ok":true}`.
- **Dock.** Logged in as the Learner, open `/`. The `navigation` landmark "Main" holds exactly Today, Reviews, Learn, Reading, Placement, Cram, Library and Settings, in that order, with Today marked current, and sits on the sea. There is no Listening (聞) glyph, and `/listening` matches no route. Approval and Import appear nowhere. Logged in as the Supervisor, the account menu lists them under "Supervisor".
- **Command menu.** Press Ctrl K. A dialog named "Where to?" opens with the search field focused. Type `kanji`: the options are Learn, Placement and Library. Press Enter: the URL is `/learn`. Open it again, click **N3** in the "Level" group, then **Reviews**: the URL is `/reviews?level=n3`. Open it again: **All** is checked.
- **Level filter.** Open `/reviews?level=n3`: the top line shows the session name and the "Level filter" with **N3** current, and no "Levels". Click **N5**: the address is `/reviews?level=N5` with no page load. Click **All**: the address is `/reviews` and the filter is gone. Open `/browse?level=n3`: no filter.
- **Session.** On `/learn` or `/reviews` there is no dock, no "Levels" and no **Where to?**; the top line shows the session's glyph and name, and a **Done for now** link points to `/`.
- **Theme.** In Settings → Look pick Ai and Dark. `document.documentElement.dataset` is `{palette: "ai", mode: "dark"}`, the page background turns navy, and a reload keeps it. `verify.sh shot / shell/ai-dark`.
- **Logged out.** In a fresh context open `/`. The page shows the sign-up split with a **Sign up** button, **Log in** (`/login`) and "What's inside", and no dock: there is no `navigation` landmark.
- **On Lambda.** Run `pnpm --filter @ibbun/api build:lambda`, then `docker build -f apps/api/lambda.Dockerfile -t ibbun-api-lambda apps/api`. Start it with `docker run -d --name api-lambda -p 9256:8080 --memory=512m -e NODE_ENV=production -e DATABASE_URL=postgres://ibbun:ibbun@host.docker.internal:5433/ibbun -e APP_URL=http://localhost:5256 -e AUTH_SECRET=<32+ bytes> -e SMTP_URL=smtp://host.docker.internal:1025 ibbun-api-lambda` (use the Postgres port from `.env`), and the function URL with `node apps/api/lambda-url-proxy.mjs 3256 http://localhost:9256/2015-03-31/functions/function/invocations`. `curl -s localhost:3256/api/health` prints `{"ok":true}`. Run `API_PORT=3256 WEB_PORT=5256 pnpm exec playwright test`: Playwright reuses the running API, starts Vite on 5256, and every spec passes, login and Reviews included. `docker logs api-lambda` shows one `REPORT` line per request.
- **Harness spec.** Run `pnpm exec playwright test --project=anonymous`. `e2e/shell.spec.ts` passes.
- **Motion.** Open `/` as a Learner and record a video (`recordVideo` in the context). The screen rises into place in about 0.4 s; on a session screen each new card rises in, and a correct answer's **Correct** pill stamps in larger and settles. In Settings → Look, picking Ai spreads the new look as a circle from the Ai button (`document.startViewTransition` exists in Chromium). With `reducedMotion: "reduce"` in the context the same steps only fade, and the look changes with a short crossfade. A slow screen shows nothing for 400 ms, then a hairline with a moving ink stroke over its "Loading…" text.

## Gotchas

- Motion lives in `platform/ui/src/motion.css` and each slice's own CSS. Judge it from a video, not one screenshot: a screenshot taken during an arrival shows it half faded.
- `/level/n5` … `/level/n1` show Today until the dashboard slice registers the level page.
- A level in the address narrows Reviews, Learn, Reading and Placement, and sets the level of Cram's picker.
- The shell reads the session again on every navigation, so the top line catches up after the Login screen navigates to `/`.
- If login says "email or password is wrong" for a seeded account, or sign-up fails with a 500, check that `DATABASE_URL` reaches the container: a local PostgreSQL on 5432 answers first and has no `ibbun` role. `/api/health` does not touch the database, so it stays green.
- The API connects as `ibbun_app`, the app role from `platform/db`'s grants migration: it reads and writes but cannot create or drop tables. A `permission denied` in `api.log` means a migration's table missed the grants; migrations and seeds run as `ibbun`.
- Better Auth only trusts the configured web origin. A second Vite on another port can log in but gets 403 on **Log out**.
- The `learner` Playwright project exists only once `slices/account/register.ts` does.

- The emulator runs one invocation at a time and crashes on a second concurrent one (`ReserveFailed: AlreadyReserved`, then a Go panic). The proxy queues requests for that reason; never point a browser at port 9256 directly.
- Under the emulator the session cookie is `__Secure-better-auth.session_token` and `Secure`, as everywhere; Chrome accepts it on `http://localhost`.
- `APP_URL` in the container must be the Vite origin Playwright uses, or Better Auth answers 403 on every POST.

## Keys

- On a session screen **Esc** is **Done for now**: it goes to `/`. The link shows the Esc mark and carries `aria-keyshortcuts="Escape"`. Esc does nothing on other screens or while a dialog is open (the dialog closes instead).
- The kit owns the keys: `useKey`, `KeyMark` and the `hotkey` prop of `Button` in `@ibbun/ui`.
