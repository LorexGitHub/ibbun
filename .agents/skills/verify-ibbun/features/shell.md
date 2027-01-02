# App shell

The shell is the web app every slice mounts into: the slice routes, a home screen built from widgets slices register, and the wayfinding. Each slice's nav entry names a `place` (`home`, `study`, `practice`, `library`, `account`, `supervisor`), a one-line `blurb`, an optional `glyph` and `rank`, and whether it is a `session`. `apps/web/src/places.ts` turns those into the account menu, the ⌘K menu and the welcome's map. The frame is karuta ([ADR 0029](../../../../docs/adr/0029-karuta-visual-design.md)): the kit's `Layout`, in four looks, each light and dark, picked in Settings. The API answers a health check, and the web app proxies `/api` to it.

## Sub-features

- `shell-home` renders Today at `/` for a logged-in Learner: `Layout` with the slices' `home` widgets, and their `home-beside` widgets handed to them through the kit's `HomeContext`. While the session check runs no frame is painted.
- `shell-fallback` sends any unknown address to `/`.
- `shell-frame`: every screen stands in the kit's `Layout`: a bar with the title or the session's name and count, and the screen. No credit stands under it. No browser scrollbar shows anywhere. A table screen that scrolls fades out softly under the bar, over the height of its own top padding, so at the top nothing is faded (issue #662).
- `shell-top` is the quiet top line: the logo (文 on a tilted card with a green edge, the same drawing as the favicon) alone on the left, a link named "ibbun" to `/`; the wide **Where to?** field (⌘K or Ctrl K) and the account button on the right. Logged out, the account button is a **Log in** pill.
- `shell-account-menu` opens from the initial in the top line: the email, Settings, the Supervisor screens (Approval, Import) for a Supervisor only, and **Log out**, which shows a toast.
- `shell-command-menu` opens on ⌘K, Ctrl K or `/` (not while typing). It lists every place the Learner can reach, grouped, and filters by label and blurb ("story" finds Learn).
- `shell-level-filter` is the `navigation` landmark "Level filter" (the kit's `LevelFilter`): All, N5, N4, N3, N2, N1, with `aria-current="true"` on the active one. It stands in the top line of a Study or Practice door, except Placement, which has its own level buttons, when the address carries `?level=`, and beside the session name in a session. Clicking a level rewrites `?level=` in place, **All** removes it. It is never stored: leaving the screen drops it.
- `shell-session` hides the rail, and shows the session's glyph and name, and the field and account button with a **Done** button to `/`, on a session screen (Reviews, Learn, a Cram practice, and a text open in Reading: a nav entry's `session` is `true`, or the list of its screens that are one). A session screen that renders `SessionCount` shows how far it is, as "2 / 5", after the name (`#session-count`). One that renders `SessionTitle` puts its own heading there instead of the glyph and name (`#session-title`), and `useLeaveBy` renames the way out and says where it leads, as **All stories** does on a text; Escape follows it. A logged-out visitor on a session screen goes to `/login?next=<that address>`, and logging in returns there (only to a path of this app).
- `shell-welcome`: logged out, `/` shows whatever a slice registered in the `welcome` slot (the account slice puts its sign-up form there, see [account.md](account.md)) and Learn, Reviews and Read under "What's inside". With no such widget the shell shows its own line with **Sign up** and **Log in**.
- `shell-theme` applies the saved look before the first paint: `<html>` carries `data-palette` and `data-mode`, read from `localStorage` key `ibbun.theme`; "Match my device" follows `prefers-color-scheme`. The looks are Tatami (`tatami`, the default), Indigo (`indigo`), Red felt (`felt`) and Snow (`snow`); a look saved under an older name becomes Tatami and keeps its mode.
- `shell-language`: the whole interface is in English or Japanese. The switch "日本語" (EN / 日) stands at the foot of the rail, at the end of the bottom bar on an upright phone, and in the top line when logged out; Settings → Look has the same choice. It changes the open screen at once, is saved in `localStorage` key `ibbun.language` (per device, like the look) and sets `<html lang>`. Meanings, translations, notes and explanations of Japanese stay in English. Each package keeps its Japanese in its `words.ts`; a nav entry has its own under `ja`.
- `shell-doors`: going from one place to another (Today, Learn, Read, Cards and the rest) slides paper doors shut (230 ms), changes the screen behind them and opens them. Moves inside a place have none, and there are none under `prefers-reduced-motion: reduce`. The way out of `/login` to a place has doors, the way in has none. While they are shut they take the taps.
- `shell-early-reads`: when a logged-in Learner goes through the doors, the next screen's reads start at the click, not after the doors have shut. A route or widget names them as `reads`; `apps/web/src/ahead.ts` keeps each answer for the screen's own `fetch`, once, for at most 5 seconds, and forgets them all when anything is saved. Moves without doors read as the screen opens.
- `shell-health` answers `GET /api/health` with `{"ok":true}`, directly and through the web proxy.
- `shell-lambda` is the same API as a Lambda function (`apps/api/src/lambda.ts`, Hono's `aws-lambda` adapter), for the stack's CloudFront and function URL. It serves every request on `APP_URL`'s origin whatever host reached it, takes the viewer's IP only from `cloudfront-viewer-address`, and reads the parameters under `SSM_PARAMETER_PATH` (such as `AUTH_SECRET`) from SSM once per cold start. Locally it runs under the Lambda Runtime Interface Emulator, with `apps/api/lambda-url-proxy.mjs` standing in for the function URL.
- `shell-rail` is the `navigation` landmark "Main" on every screen that is not a session, for a logged-in Learner, with `aria-current="page"` on the place the Learner is at: 今日 Today, 習う Learn, 読む Read and 札箱 Cards, each with a count a slice reported (`useHome().waiting`). It is on the left, and at the bottom on an upright phone. "Where to?" and the account menu stay in the bar; Cards is also current on Placement, Cram and the level pages, which are reached from it, so there are no doors between them.

## How to get to it (user POV)

- Open `http://localhost:5173/`.
- Open any path no slice registers, such as `http://localhost:5173/nowhere`.
- Press Ctrl K anywhere, or click **Where to?**.
- Click the initial at the right of the top line.

## Driving it with Playwright

Preconditions:

- `verify.sh doctor` reports every line `ok`.

- **Home.** Logged in as the Learner, open `/`. Run `verify.sh shot / shell/home`. `home.aria.txt` contains the `navigation` landmark "Main" with Today, Learn, Read and Cards. Click **Read**: the page changes without a load and stands in the same frame.
- **Levels.** On `/browse` press Ctrl K, click **N3** in the "Level" group, then **N3 level page**. The URL is `/level/n3` and the N3 box is marked.
- **Fallback.** Open `/nowhere`. Run `verify.sh shot /nowhere shell/fallback`. The address becomes `/`.
- **Health.** Run `curl -s http://localhost:5173/api/health` and `curl -s http://localhost:3000/api/health`. Both print `{"ok":true}`.
- **Supervisor screens.** Logged in as the Learner, open the account menu: Approval and Import appear nowhere. Logged in as the Supervisor, the account menu lists them under "Supervisor".
- **Command menu.** Press Ctrl K. A dialog named "Where to?" opens with the search field focused. Type `story`: the one option is Learn. Press Enter: the URL is `/learn`. Open it again and choose **Reviews**: the URL is `/reviews`. There is no list of levels beside the places.
- **Level filter.** Open `/reviews?level=n3`: the top line shows the session name and the "Level filter" with **N3** current. Click **N5**: the address is `/reviews?level=N5` with no page load. Click **All**: the address is `/reviews` and the filter is gone. Open `/browse?level=n3`: no filter.
- **Session.** On `/learn` or `/reviews` there is no rail and no **Where to?**; the top line shows the session's glyph and name, and a **Done** link points to `/`.
- **Theme.** In Settings → Look pick Indigo and Dark. `document.documentElement.dataset` is `{palette: "indigo", mode: "dark"}`, the page background turns navy, and a reload keeps it. `verify.sh shot / shell/indigo-dark`.
- **Language.** Logged in, click **日本語** at the foot of the rail. The rail reads 今日, 習う, 読む and 札箱 with no English under them, and `document.documentElement.lang` is `ja`. Open `/browse`: the title is あなたの札 and the meanings are still English. Reload: it is still Japanese. Click the switch again: everything is English.
- **Logged out.** In a fresh context open `/`. The page shows the reading card and the sign-up form with a **Sign up** button, **Log in** (`/login`) and "What's inside", and no rail: there is no `navigation` landmark.
- **On Lambda.** Run `pnpm --filter @ibbun/api build:lambda`, then `docker build -f apps/api/lambda.Dockerfile -t ibbun-api-lambda apps/api`. Start it with `docker run -d --name api-lambda -p 9256:8080 --memory=512m -e NODE_ENV=production -e DATABASE_URL=postgres://ibbun:ibbun@host.docker.internal:5433/ibbun -e APP_URL=http://localhost:5256 -e AUTH_SECRET=<32+ bytes> -e SMTP_URL=smtp://host.docker.internal:1025 ibbun-api-lambda` (use the Postgres port from `.env`), and the function URL with `node apps/api/lambda-url-proxy.mjs 3256 http://localhost:9256/2015-03-31/functions/function/invocations`. `curl -s localhost:3256/api/health` prints `{"ok":true}`. Run `API_PORT=3256 WEB_PORT=5256 pnpm exec playwright test`: Playwright reuses the running API, starts Vite on 5256, and every spec passes, login and Reviews included. `docker logs api-lambda` shows one `REPORT` line per request.
- **Early reads.** Run `pnpm exec playwright test --project=learner slices/dashboard/tests/early-reads.spec.ts`. On each place of the rail every `/api/` read starts while `.doors` carries `data-shut`, and is sent once.
- **Harness spec.** Run `pnpm exec playwright test --project=anonymous`. `e2e/shell.spec.ts` passes.
- **Motion.** Open `/browse` as a Learner and record a video (`recordVideo` in the context). The screen rises into place in about 0.4 s; on a session screen each new card rises in, and a correct answer's **Correct** pill stamps in larger and settles. In Settings → Look, picking Indigo spreads the new look as a circle from the Indigo button (`document.startViewTransition` exists in Chromium). With `reducedMotion: "reduce"` in the context the same steps only fade, and the look changes with a short crossfade. A slow screen shows nothing for 400 ms, then a hairline with a moving ink stroke over its "Loading…" text.

## Gotchas

- Motion lives in `platform/ui/src/motion.css` and each slice's own CSS. Judge it from a video, not one screenshot: a screenshot taken during an arrival shows it half faded.
- A level in the address narrows Reviews, Learn, Reading and Placement, and sets the level of Cram's shelf, which shows its own level buttons instead of the bar's.
- The shell reads the session again on every navigation, so the top line catches up after the Login screen navigates to `/`.
- If login says "email or password is wrong" for a seeded account, or sign-up fails with a 500, check that `DATABASE_URL` reaches the container: a local PostgreSQL on 5432 answers first and has no `ibbun` role. `/api/health` does not touch the database, so it stays green.
- The API connects as `ibbun_app`, the app role that the migration runner (`platform/db/src/app-role.ts`) creates and grants each schema to: it reads and writes but cannot create or drop tables. A `permission denied` in `api.log` means the table was made outside the migration runner; migrations and seeds run as `ibbun`.
- Better Auth only trusts the configured web origin. A second Vite on another port can log in but gets 403 on **Log out**.
- The `learner` Playwright project exists only once `slices/account/register.ts` does.

- The emulator runs one invocation at a time and crashes on a second concurrent one (`ReserveFailed: AlreadyReserved`, then a Go panic). The proxy queues requests for that reason; never point a browser at port 9256 directly.
- Under the emulator the session cookie is `__Secure-better-auth.session_token` and `Secure`, as everywhere; Chrome accepts it on `http://localhost`.
- `APP_URL` in the container must be the Vite origin Playwright uses, or Better Auth answers 403 on every POST.

## Keys

- On a session screen **Esc** is **Done**: it goes to `/`. The link shows the Esc mark and carries `aria-keyshortcuts="Escape"`. Esc does nothing on other screens or while a dialog is open (the dialog closes instead).
- The kit owns the keys: `useKey`, `KeyMark` and the `hotkey` prop of `Button` in `@ibbun/ui`.
