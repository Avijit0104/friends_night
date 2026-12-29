# ai.md — Friend's Night (the game hub)

> Handoff note for AI agents. Read this first, then [README.md](README.md) and [GUIDE.md](GUIDE.md) (the parked Oracle hosting guide). Owner: **Avijit Bose** (`Avijit0104`). See also `../ai.md` and `C:\claude_work\SKILLS-AND-RULES.md`.

## What this is

**Friend's Night** is the **landing/hub page** that gathers all the owner's party games in one place — pick a game, share the room code, bots fill the empty seats. It's not a game itself, just an attractive hub that links to each game's own Cloudflare Worker.

- **Live:** https://friends-night.avibose000.workers.dev (Cloudflare Workers, static files only)
- **GitHub:** `Avijit0104/friends_night` (push to `main` → live in a minute or two)

## Status

Done and live. Lists: Vault Rush, Chor Police Dakat Babu, Ram Shaayam Jadu Madhu, The Lost Frontier, Sat Guti, Chiclet (added 2026-12-12), Baraf Jal (added 2026-12-13), Lane Runner (in development, added 2026-12-19), Spark Rush (added 2026-12-24, next to Lane Runner in Races), Double Take (in development, added 2026-12-29, after The Lost Frontier in Adventures). Underroot was taken off the hub on 2026-12-29 at the owner's request (its own repo and Worker are untouched). *Developed by Avijit Bose.*

## ⚠ Duplicate checkout

`C:\claude_work\games\landing page for games` is the **same GitHub repo** (`Avijit0104/friends_night`) checked out a second time. **Edit this folder (`friends_night`); treat `landing page for games` as a stale duplicate.**

## Structure

- `hub/` — the hub page (plain HTML/CSS/JS, no build step). **`hub/games.json` is the list of games** — this is what you edit to add/change a game card.
- `wrangler.jsonc` — hosts `hub/` on Cloudflare Workers (free, static). Worker name `friends-night`. Its `build` step runs **`scripts/check-games.mjs` before every deploy**: it validates `games.json` (ids, URLs, `[min,max]` people, colours, dates, sections, that every icon/screenshot file exists) and that the "Developed by Avijit Bose" credit is on the page, and **stops the deploy** if anything is wrong. Run it by hand: `node scripts/check-games.mjs`.
- `server/` + `GUIDE.md` — an alternative one-server **Oracle Cloud** setup. **Not in use** (Oracle needs a card the owner doesn't have). Kept for later.

## Game links the hub points at

| Game | Address |
|---|---|
| Chor Police Dakat Babu | https://cpdb.avibose000.workers.dev |
| Ram Shaayam Jadu Madhu | https://rsjm.avibose000.workers.dev |
| Vault Rush | https://vault-rush.avibose000.workers.dev |
| The Lost Frontier | https://lost-frontier.avibose000.workers.dev |
| Sat Guti | https://7-guti.avibose000.workers.dev |
| Chiclet | https://chiclet.avibose000.workers.dev |
| Baraf Jal | https://baraf-jal.avibose000.workers.dev |
| Lane Runner (in development) | https://lane-runner.avibose000.workers.dev |
| Double Take (in development) | https://double-take.avibose000.workers.dev |
| Spark Rush | https://spark-rush.avibose000.workers.dev (repo `Avijit0104/spark_rush_avi`; has `/healthz`, `/live` with open rooms, `?room=`, `#name=`) |

## Adding a game (the main task here)

1. Put its icon in `hub/games/<id>/` (square PNG/SVG; screenshots optional).
2. Copy an entry in `hub/games.json` and edit: `id` (lowercase unique), `url` (where **Play** goes), `health` (a fast endpoint like `/healthz` for the status light), `humans` `[min,max]` people (bots fill the rest), plus `name`/`short`/`tagline`/`about`/`howTo`/`seats`/`time`/`tags`/`accent`/`bg`/`icon`/`screenshots`. `stage: "dev"` gives a diagonal "NOT READY YET" watermark and "In development" (Play still works) — remove when ready. `subdomain`/`repo`/`branch`/`port` are only for the parked Oracle setup.
   Newer fields (2026-12-12): `section` (one of the top-level `sections`: `classics` / `party` / `adventure`; cards are grouped under those headings), `added` (`YYYY-MM-DD`, shows a **NEW** badge for 30 days), `hints` (device chips like "📱 Turn your phone sideways"), `live` (path like `/live` answering `{"rooms":n,"players":m}` with CORS, shows "🔥 N people playing now"), `bgAngle` + 3+ `bg` colours for a multi-stop sky. Screenshots are **WebP** (~30 KB each, phone portrait or landscape; landscape ones get a wide frame).
3. Run `node scripts/check-games.mjs`, then push. The new card appears.

## Hub features (2026-12-12)

- **Join a friend's game:** type a room code + pick the game, or paste an invite link; opens `<url>?room=CODE`. All games accept `?room=`.
- **Your name:** typed once on the hub (`localStorage fn_name`), sent to the game as **`#name=…`** in the URL fragment (never reaches a server). CPDB, RSJM, Vault Rush, Lost Frontier and Sat Guti read it into their own saved-name key on load. Underroot and Chiclet do too once their `hub-name-live` branches are live.
- **Continue:** the last launched game (`fn_last`) gets a "Continue: …" button and a "Last played" badge.
- **Live counts:** CPDB, RSJM, Vault Rush and Lost Frontier have a `/live` endpoint (Worker, CORS `*`, cached 15 s per Worker instance). Underroot and Chiclet get one on their `hub-name-live` branches (one Durable Object per room there, so rooms report to a small counter object); this hub's `live-underroot-chiclet` branch turns their counts on, so merge it after those games are live (until then the hub just falls back to the plain status check). Sat Guti is peer-to-peer (no server rooms), so no count.
- **Player filter:** chips 1–8 plus "9+" (games whose max is above 8).
- **Analytics:** top-level `analyticsToken` in `games.json` turns on Cloudflare Web Analytics (free, no cookies). Empty until the owner creates the site in the Cloudflare dashboard and pastes the token.
- **Launcher look (2026-12-16, phone first):** games are grouped under their `sections` headings (title only, no blurb). Each game is a square art tile: icon, status dot, NEW/BETA badge, 👥 min–max tag, 🔥 live count, name under it. The whole tile plays; the small "i" opens the details sheet (tagline, how to play, screenshots). Two tiles per row on phones, three from 560px, auto-fill from 720px. Open rooms is one short strip above the player filter; the player filter is a segmented bar that never scrolls sideways.
- CSS: `[hidden]` always wins (it used to be beaten by `.btn`, which showed the Install button when it shouldn't); entrance animations use `backwards` fill so content is visible even if animations never run.

## Testing Workers locally on this PC

Windows **Smart App Control** blocks freshly downloaded `workerd.exe` (newer Wrangler versions fail with `spawn UNKNOWN`). Use the already-trusted copy in `C:\claude_work\games
ew_game_idea\game
ode_modules\.bin\wrangler` (4.160) for `wrangler dev` / `deploy`. Never turn Smart App Control off.

## Preview locally

`python -m http.server -d hub` (or `npx serve hub`); for Cloudflare's own server `npx wrangler@4 dev`.

## Context

The hub was the reason all the games moved to Cloudflare Workers (free, no card, no cold start, rooms survive restarts). Render's free plan gives only 750 server-hours/month shared across everything, which three always-on game servers would blow past — Cloudflare's per-request/Durable-Object model avoids that; games sleep when idle.

## Sensible next steps

Keep `games.json` current as games change status (e.g. flip `stage` off when a game is ready). Keep editing `friends_night`, not the duplicate. Possible next: `#name=` support + `/live` in Underroot and Chiclet; analytics token from the owner.
- Open rooms (2026-12-15): each game's `/live` may add `"open": [{room, host, players, max}]` for rooms whose host turned on "🌍 Let anyone join" (off by default) and that are still in the lobby with a free seat. The hub shows them in a sideways "Open rooms" strip above the player picker; tapping one launches `<game>?room=CODE#name=…`. Live counts refresh every 30 s. Sat Guti is peer-to-peer and has no list.
