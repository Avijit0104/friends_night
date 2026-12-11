# ai.md — Friend's Night (the game hub)

> Handoff note for AI agents. Read this first, then [README.md](README.md) and [GUIDE.md](GUIDE.md) (the parked Oracle hosting guide). Owner: **Avijit Bose** (`Avijit0104`). See also `../ai.md` and `C:\claude_work\SKILLS-AND-RULES.md`.

## What this is

**Friend's Night** is the **landing/hub page** that gathers all the owner's party games in one place — pick a game, share the room code, bots fill the empty seats. It's not a game itself, just an attractive hub that links to each game's own Cloudflare Worker.

- **Live:** https://friends-night.avibose000.workers.dev (Cloudflare Workers, static files only)
- **GitHub:** `Avijit0104/friends_night` (push to `main` → live in a minute or two)

## Status

Done and live. Lists: Vault Rush, Chor Police Dakat Babu, Ram Shaayam Jadu Madhu, The Lost Frontier, Underroot (marked in development), Sat Guti, Chiclet (added 2026-12-12). *Developed by Avijit Bose.*

## ⚠ Duplicate checkout

`C:\claude_work\games\landing page for games` is the **same GitHub repo** (`Avijit0104/friends_night`) checked out a second time. **Edit this folder (`friends_night`); treat `landing page for games` as a stale duplicate.**

## Structure

- `hub/` — the hub page (plain HTML/CSS/JS, no build step). **`hub/games.json` is the list of games** — this is what you edit to add/change a game card.
- `wrangler.jsonc` — hosts `hub/` on Cloudflare Workers (free, static). Worker name `friends-night`.
- `server/` + `GUIDE.md` — an alternative one-server **Oracle Cloud** setup. **Not in use** (Oracle needs a card the owner doesn't have). Kept for later.

## Game links the hub points at

| Game | Address |
|---|---|
| Chor Police Dakat Babu | https://cpdb.avibose000.workers.dev |
| Ram Shaayam Jadu Madhu | https://rsjm.avibose000.workers.dev |
| Vault Rush | https://vault-rush.avibose000.workers.dev |
| The Lost Frontier | https://lost-frontier.avibose000.workers.dev |
| Underroot (in development) | https://under-root.avibose000.workers.dev |
| Sat Guti | https://7-guti.avibose000.workers.dev |
| Chiclet | https://chiclet.avibose000.workers.dev |

## Adding a game (the main task here)

1. Put its icon in `hub/games/<id>/` (square PNG/SVG; screenshots optional).
2. Copy an entry in `hub/games.json` and edit: `id` (lowercase unique), `url` (where **Play** goes), `health` (a fast endpoint like `/healthz` for the status light), `humans` `[min,max]` people (bots fill the rest), plus `name`/`short`/`tagline`/`about`/`howTo`/`seats`/`time`/`tags`/`accent`/`bg`/`icon`/`screenshots`. `stage: "dev"` gives a diagonal "NOT READY YET" watermark and "In development" (Play still works) — remove when ready. `subdomain`/`repo`/`branch`/`port` are only for the parked Oracle setup.
3. Push. The new card appears.

## Preview locally

`python -m http.server -d hub` (or `npx serve hub`); for Cloudflare's own server `npx wrangler@4 dev`.

## Context

The hub was the reason all the games moved to Cloudflare Workers (free, no card, no cold start, rooms survive restarts). Render's free plan gives only 750 server-hours/month shared across everything, which three always-on game servers would blow past — Cloudflare's per-request/Durable-Object model avoids that; games sleep when idle.

## Sensible next steps

Keep `games.json` current as games change status (e.g. flip `stage` off when a game is ready). Keep editing `friends_night`, not the duplicate.
