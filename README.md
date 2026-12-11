# 🌙 Friend's Night

Party games for your phone, all in one place. Pick a game, share the room code, and bots fill the empty seats.

**Games:** Vault Rush · Chor Police Dakat Babu · Ram Shaayam Jadu Madhu · The Lost Frontier · Underroot (in development) · Sat Guti · Chiclet

*Developed by Avijit Bose*
***https://friends-night.avibose000.workers.dev***

---

## What's in here

- `hub/`: the Friend's Night page (plain HTML/CSS/JS, no build step). `hub/games.json` lists the games.
- `wrangler.jsonc`: hosts `hub/` on Cloudflare Workers (free plan, static files only).
- `server/` + [GUIDE.md](GUIDE.md): an alternative setup for one Oracle Cloud server. Not in use (Oracle needs a card).

## Hosting (Cloudflare, free)

The hub is a Cloudflare Worker named `friends-night`, connected to this GitHub repo. Every push to `main` goes live within a minute or two. Each game is its own Cloudflare Worker, and the hub just links to it. (The old Render copies still exist as backups.)

| Game | Address |
|---|---|
| Chor Police Dakat Babu | https://cpdb.avibose000.workers.dev |
| Ram Shaayam Jadu Madhu | https://rsjm.avibose000.workers.dev |
| Vault Rush | https://vault-rush.avibose000.workers.dev |
| The Lost Frontier | https://lost-frontier.avibose000.workers.dev |
| Underroot (in development) | https://under-root.avibose000.workers.dev |
| Sat Guti | https://7-guti.avibose000.workers.dev |
| Chiclet | https://chiclet.avibose000.workers.dev |

## Adding a game

1. Put its icon in `hub/games/<id>/` (square PNG or SVG; screenshots optional).
2. Copy an entry in `hub/games.json` and change it:
   - `id`: lowercase, unique, e.g. `ludo`
   - `url`: the game's address (where **Play** goes)
   - `health`: an address on the game that answers quickly, e.g. `/healthz` (drives the status light)
   - `humans`: `[min, max]` **people** (bots fill the rest), used by the "How many of you?" filter
   - `name`, `short`, `tagline`, `about`, `howTo`, `seats`, `time`, `tags`, `accent`, `bg`, `icon`, `screenshots`: what the card and the "How to play" sheet show. `bg` takes two colours, or more for a multi-stop sky (put the darkest last; optional `bgAngle` sets the direction, default 160)
   - `stage` (optional): `"dev"` for a game that isn't finished. Its card gets a diagonal "NOT READY YET" watermark and says "In development" instead of "Ready to play"; Play still works. Remove the line when the game is ready.
   - `subdomain`, `repo`, `branch`, `port`: only used by the Oracle setup
3. Push. The new card appears on the hub.

## Preview on your computer

`python -m http.server -d hub` (or `npx serve hub`), then open the address it prints. To test with Cloudflare's own server: `npx wrangler@4 dev`.
