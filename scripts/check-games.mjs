#!/usr/bin/env node
// Friend's Night — pre-deploy check. Runs automatically before every Cloudflare deploy (wrangler.jsonc →
// "build"), and by hand with:  node scripts/check-games.mjs
// If anything is wrong it prints what and where, and the deploy stops, so a typo in hub/games.json can
// never take the live hub down.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const hub = join(root, 'hub');
const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);

// ---- the page itself ----
for (const f of ['index.html', 'app.js', 'style.css', 'sw.js', 'manifest.webmanifest', 'games.json', '404.html']) {
  if (!existsSync(join(hub, f))) err('hub', `${f} is missing`);
}
try {
  execFileSync(process.execPath, ['--check', join(hub, 'app.js')], { stdio: 'pipe' });
  execFileSync(process.execPath, ['--check', join(hub, 'sw.js')], { stdio: 'pipe' });
} catch (e) {
  err('hub/app.js or sw.js', `JavaScript syntax error:\n${String(e.stderr || e.message).trim()}`);
}
const html = existsSync(join(hub, 'index.html')) ? readFileSync(join(hub, 'index.html'), 'utf8') : '';
if (!/Developed by <b>Avijit Bose<\/b>/.test(html)) err('hub/index.html', 'the "Developed by Avijit Bose" credit line is missing (it must stay on every screen)');

// ---- games.json ----
let data;
try {
  data = JSON.parse(readFileSync(join(hub, 'games.json'), 'utf8'));
} catch (e) {
  err('hub/games.json', `is not valid JSON: ${e.message}`);
}

if (data) {
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const sectionIds = new Set();
  if (data.sections !== undefined) {
    if (!Array.isArray(data.sections)) err('sections', 'must be a list');
    else data.sections.forEach((s, i) => {
      const at = `sections[${i}]`;
      if (!s || typeof s.id !== 'string' || !/^[a-z0-9-]+$/.test(s.id)) err(at, 'needs an "id" (lowercase letters, digits, dashes)');
      else if (sectionIds.has(s.id)) err(at, `the id "${s.id}" is used twice`);
      else sectionIds.add(s.id);
      if (!s || typeof s.title !== 'string' || !s.title.trim()) err(at, 'needs a "title"');
    });
  }
  if (data.analyticsToken && !/^[a-f0-9]{16,64}$/i.test(data.analyticsToken)) err('analyticsToken', 'should be the hex token from Cloudflare Web Analytics (or empty)');
  if (!['links', 'own-server', undefined].includes(data.hosting)) err('hosting', 'must be "links" or "own-server"');

  if (!Array.isArray(data.games) || !data.games.length) err('games', 'must be a non-empty list');
  else {
    const ids = new Set();
    const urls = new Set();
    data.games.forEach((g, i) => {
      const at = `games[${i}]${g && g.id ? ` (${g.id})` : ''}`;
      if (!g || typeof g !== 'object') return err(at, 'is not an object');
      for (const k of ['id', 'name', 'tagline', 'about', 'seats', 'time', 'url', 'icon', 'accent']) {
        if (typeof g[k] !== 'string' || !g[k].trim()) err(at, `"${k}" is missing or empty`);
      }
      if (typeof g.id === 'string') {
        if (!/^[a-z0-9-]+$/.test(g.id)) err(at, '"id" may only use lowercase letters, digits and dashes');
        if (ids.has(g.id)) err(at, `the id "${g.id}" is used twice`);
        ids.add(g.id);
      }
      if (typeof g.url === 'string') {
        let u = null;
        try { u = new URL(g.url); } catch { err(at, `"url" is not a valid address: ${g.url}`); }
        if (u && u.protocol !== 'https:') err(at, '"url" must start with https://');
        if (u && (u.search || u.hash)) err(at, '"url" must not contain ? or # (the hub adds ?room= and #name=)');
        if (urls.has(g.url)) err(at, `"url" is the same as another game's`);
        urls.add(g.url);
      }
      if (!Array.isArray(g.humans) || g.humans.length !== 2 || !g.humans.every(Number.isInteger) || g.humans[0] < 1 || g.humans[0] > g.humans[1]) {
        err(at, '"humans" must be [min, max] people, whole numbers, 1 ≤ min ≤ max');
      }
      if (!Array.isArray(g.howTo) || !g.howTo.length || !g.howTo.every((s) => typeof s === 'string' && s.trim())) err(at, '"howTo" must be a list of steps');
      if (!Array.isArray(g.tags) || !g.tags.every((s) => typeof s === 'string')) err(at, '"tags" must be a list of words');
      if (g.hints !== undefined && (!Array.isArray(g.hints) || !g.hints.every((s) => typeof s === 'string' && s.trim()))) err(at, '"hints" must be a list of short texts');
      if (typeof g.accent === 'string' && !HEX.test(g.accent)) err(at, `"accent" must be a colour like #ffc94a, not ${g.accent}`);
      if (!Array.isArray(g.bg) || g.bg.length < 2 || !g.bg.every((c) => HEX.test(c))) err(at, '"bg" must be a list of 2 or more colours like #3a1a7a');
      if (g.bgAngle !== undefined && !(Number.isFinite(g.bgAngle) && g.bgAngle >= 0 && g.bgAngle <= 360)) err(at, '"bgAngle" must be 0–360');
      if (typeof g.icon === 'string' && !existsSync(join(hub, g.icon))) err(at, `icon file not found: hub/${g.icon}`);
      if (!Array.isArray(g.screenshots)) err(at, '"screenshots" must be a list (can be empty)');
      else g.screenshots.forEach((s) => { if (!existsSync(join(hub, s))) err(at, `screenshot not found: hub/${s}`); });
      if (g.stage !== undefined && g.stage !== 'dev') err(at, '"stage" can only be "dev" (or leave it out when the game is ready)');
      for (const k of ['health', 'live']) {
        if (g[k] !== undefined && (typeof g[k] !== 'string' || !g[k].startsWith('/'))) err(at, `"${k}" must be a path starting with /`);
      }
      if (g.added !== undefined) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(g.added) || Number.isNaN(Date.parse(g.added))) err(at, '"added" must be a date like 2026-12-12');
      }
      if (sectionIds.size && g.section !== undefined && !sectionIds.has(g.section)) err(at, `"section" "${g.section}" isn't one of the sections (${[...sectionIds].join(', ')})`);
      if (sectionIds.size && g.section === undefined) warnings.push(`${at}: no "section", it will be listed under "More games"`);
    });
  }
}

for (const w of warnings) console.warn(`⚠ ${w}`);
if (errors.length) {
  console.error(`\n✖ Friend's Night check failed (${errors.length} problem${errors.length > 1 ? 's' : ''}). Nothing was deployed.\n`);
  for (const e of errors) console.error(`  • ${e}`);
  console.error('');
  process.exit(1);
}
console.log(`✔ Friend's Night check passed: ${data.games.length} games, ${(data.sections || []).length} sections.`);
