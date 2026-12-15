/* Friend's Night — hub page logic.
 * Reads games.json, draws the cards (grouped in sections), checks each game server (and how many people
 * are playing, for games that report it), and launches games: plain Play, "Continue" your last game, or
 * "Join a friend's game" with a room code / invite link. Your name, typed once here, travels to the game
 * in the URL fragment (#name=…), which browsers never send to any server. */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  const NEW_FOR_DAYS = 30;     // a game shows a NEW badge this long after its "added" date
  const MAX_CHIP = 8;          // player chips 1..8, then one "9+" chip for bigger groups
  const NAME_MAX = 16;

  // games.json "hosting":
  //   "links"      (default) each game has its own address in `url` (Cloudflare, Render, ...).
  //   "own-server" the hub and the games share one server (GUIDE.md, Oracle): every game is at
  //                <subdomain>.<this host> and has a same-origin status check at /status/<id>.
  const host = location.hostname;
  let onOwnServer = false; // set once games.json is loaded

  const gameUrl = (g) => (onOwnServer && g.subdomain ? `https://${g.subdomain}.${host}/` : g.url);

  let games = [];
  let sections = [];
  const status = {}; // id -> 'checking' | 'online' | 'waking' | 'offline'
  let humans = Number(store.get('fn_humans')) || 0; // 0 = any, MAX_CHIP + 1 = "9+"
  const byId = (id) => games.find((g) => g.id === id);
  // compact label for buttons: the short name when it really is short ("CPDB"), else the full name
  const label = (g) => (g.short && g.short.length <= 9 ? g.short : g.name);

  /* ---------------- scenery ---------------- */
  function buildSky() {
    // stars
    const stars = $('#stars');
    const n = innerWidth < 600 ? 55 : 110;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = 'star' + (Math.random() < 0.12 ? ' big' : '');
      s.style.left = Math.random() * 100 + '%';
      s.style.top = Math.random() * 75 + '%';
      s.style.setProperty('--d', (2.5 + Math.random() * 4).toFixed(1) + 's');
      s.style.setProperty('--delay', (-Math.random() * 6).toFixed(1) + 's');
      frag.appendChild(s);
    }
    stars.appendChild(frag);

    // fairy-light bulbs along the wire, switched on one after another
    const svg = $('#lights');
    const path = svg.querySelector('.wire');
    const bulbs = document.createElement('div');
    bulbs.className = 'bulbs';
    const colors = ['#ffcf6e', '#ff7a9c', '#7fd6ff', '#9dff8a', '#ffa45c', '#d59bff'];
    const count = innerWidth < 600 ? 13 : 24;
    const len = path.getTotalLength();
    for (let i = 1; i < count; i++) {
      const p = path.getPointAtLength((len * i) / count);
      const b = document.createElement('i');
      b.className = 'bulb';
      b.style.left = (p.x / 1200) * 100 + '%';
      b.style.top = (p.y / 140) * (svg.getBoundingClientRect().height || 120) + 'px';
      b.style.setProperty('--c', colors[i % colors.length]);
      b.style.setProperty('--on', (0.15 + i * 0.05).toFixed(2) + 's');
      bulbs.appendChild(b);
    }
    svg.after(bulbs);

    // floating lanterns
    if (!reduceMotion) {
      const box = $('#lanterns');
      const m = innerWidth < 600 ? 4 : 7;
      for (let i = 0; i < m; i++) {
        const l = document.createElement('i');
        l.className = 'lantern';
        l.style.left = 5 + Math.random() * 90 + '%';
        l.style.setProperty('--t', 20 + Math.random() * 16 + 's');
        l.style.setProperty('--delay', -Math.random() * 30 + 's');
        l.style.setProperty('--s', (0.55 + Math.random() * 0.6).toFixed(2));
        l.style.setProperty('--drift', (Math.random() * 80 - 40).toFixed(0) + 'px');
        box.appendChild(l);
      }
    }
  }

  /* ---------------- player-count chips ---------------- */
  function buildChips() {
    const biggest = Math.max(6, ...games.map((g) => g.humans[1]));
    const top = Math.min(biggest, MAX_CHIP);
    const opts = [[0, 'Any']].concat(Array.from({ length: top }, (_, i) => [i + 1, String(i + 1)]));
    if (biggest > MAX_CHIP) opts.push([MAX_CHIP + 1, `${MAX_CHIP + 1}+`]);
    if (humans > opts[opts.length - 1][0]) humans = 0;
    const box = $('#chips');
    box.innerHTML = opts.map(([v, label]) => {
      const aria = !v ? 'Any number of players' : v > MAX_CHIP ? `${MAX_CHIP + 1} or more players` : `${v} player${v > 1 ? 's' : ''}`;
      return `<button class="chip" type="button" role="radio" data-n="${v}" aria-checked="${v === humans}" aria-label="${aria}">${label}</button>`;
    }).join('');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      humans = Number(b.dataset.n);
      store.set('fn_humans', humans);
      box.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-checked', String(c === b)));
      applyFilter();
    });
    // arrow keys move between chips (radiogroup pattern)
    box.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const all = [...box.querySelectorAll('.chip')];
      const i = all.indexOf(document.activeElement);
      const next = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
      next.focus(); next.click();
    });
  }

  function fits(g) {
    if (!humans) return true;
    if (humans > MAX_CHIP) return g.humans[1] > MAX_CHIP; // "9+": games that take 9 or more people
    return humans >= g.humans[0] && humans <= g.humans[1];
  }

  function applyFilter() {
    games.forEach((g) => {
      const card = document.getElementById('card-' + g.id);
      if (!card) return;
      const ok = fits(g);
      card.classList.toggle('dim', !ok);
      $('.fit', card).hidden = ok;
    });
  }

  /* ---------------- cards ---------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const statusText = { checking: 'Checking…', online: 'Ready to play', waking: 'Waking up…', offline: 'Offline right now' };
  // games.json "stage": "dev" = still being built: playable, but labelled as such
  const isDev = (g) => g && g.stage === 'dev';
  const statusLabel = (g, s) => (isDev(g) && s === 'online' ? 'In development' : statusText[s]);
  // "added": "YYYY-MM-DD" → NEW badge for NEW_FOR_DAYS days
  const isNew = (g) => {
    const t = Date.parse(g.added || '');
    return Number.isFinite(t) && Date.now() - t < NEW_FOR_DAYS * 864e5 && Date.now() >= t;
  };
  const lastPlayed = () => { try { return JSON.parse(store.get('fn_last') || 'null'); } catch { return null; } };

  // "bg" with more than two colours = a multi-stop sky (e.g. day to night), at "bgAngle" degrees (default 160)
  const cardBg = (g) => (g.bg.length > 2 ? `--card-bg:linear-gradient(${Number(g.bgAngle) || 160}deg,${g.bg.map(esc).join(',')});` : '');
  // sheets and the launch screen use the last (darkest) two colours, so their text stays readable
  const darkPair = (g) => g.bg.slice(-2);

  // compact "who can play" for the card: 👥 4–8 (the long seats text stays in the details sheet)
  const people = (g) => (g.humans[0] === g.humans[1] ? `${g.humans[0]}` : `${g.humans[0]}–${g.humans[1]}`);
  const sideways = (g) => (g.hints || []).some((h) => /sideways|landscape/i.test(h));

  // One compact row per game: icon (with the status light on it), name + badges, one-line tagline,
  // a short info line, and Play. Tapping anywhere else on the card opens the details sheet.
  function cardHTML(g, i) {
    const last = lastPlayed();
    const badges = [
      isNew(g) ? '<span class="badge new">NEW</span>' : '',
      last && last.id === g.id ? '<span class="badge last">Last played</span>' : '',
    ].join('');
    return `
    <article class="card${isDev(g) ? ' dev' : ''}" id="card-${esc(g.id)}" style="--accent:${esc(g.accent)};--bg1:${esc(g.bg[0])};--bg2:${esc(g.bg[1])};${cardBg(g)}--in:${(0.3 + i * 0.05).toFixed(2)}s">
      ${isDev(g) ? '<div class="dev-mark" aria-hidden="true"><span>NOT READY YET</span></div>' : ''}
      <div class="card-icon" style="--bob:${-i * 0.7}s">
        <img src="${esc(g.icon)}" alt="" width="58" height="58" />
        <span class="status" data-s="checking"${isDev(g) ? ' data-dev' : ''}><i></i><span class="sr">${statusText.checking}</span></span>
      </div>
      <div class="card-text">
        <h3 class="card-name"><button class="card-open" type="button" data-info="${esc(g.id)}" aria-label="${esc(g.name)}: how to play">${esc(g.name)}</button>${badges}</h3>
        <p class="card-tag">${esc(g.tagline)}</p>
      </div>
      <p class="card-meta">
        <span>👥 ${people(g)}</span><span>⏱ ${esc(g.time)}</span>${sideways(g) ? '<span>📱 Sideways</span>' : ''}
        <span class="live" hidden></span>
        <span class="warn fit" hidden>for ${g.humans[0]}–${g.humans[1]}</span>
      </p>
      <a class="btn primary play" href="${esc(gameUrl(g))}" data-play="${esc(g.id)}" aria-label="Play ${esc(g.name)}">Play <span class="arrow">▶</span></a>
    </article>`;
  }

  function soonHTML(i) {
    return `
    <article class="card soon" style="--in:${(0.3 + i * 0.05).toFixed(2)}s">
      <span class="cup" aria-hidden="true">🍵</span>
      <p><b>Next game is brewing…</b> More are on the way.</p>
    </article>`;
  }

  // Cards grouped by games.json "sections" (in that order); games without a known section go last.
  function renderCards() {
    const wrap = $('#games');
    const known = new Set(sections.map((s) => s.id));
    const groups = sections.map((s) => ({ ...s, games: games.filter((g) => g.section === s.id) }))
      .concat([{ id: 'more', title: '✨ More games', blurb: '', games: games.filter((g) => !known.has(g.section)) }])
      .filter((s) => s.games.length);
    let i = 0;
    wrap.innerHTML = groups.map((s, k) => `
      <section class="game-section" aria-labelledby="sec-${esc(s.id)}">
        <div class="section-head" style="--in:${(0.8 + i * 0.1).toFixed(2)}s">
          <h2 id="sec-${esc(s.id)}">${esc(s.title)}</h2>
          ${s.blurb ? `<p>${esc(s.blurb)}</p>` : ''}
        </div>
        <div class="grid">${s.games.map((g, j) => cardHTML(g, i++).replace('<article class="card', s.games.length % 2 && j === s.games.length - 1 ? '<article class="card wide' : '<article class="card')).join('')}${k === groups.length - 1 ? soonHTML(i++) : ''}</div>
      </section>`).join('');
    applyFilter();
    // once a card has faded in, drop the entrance animation so later changes can't replay it
    wrap.addEventListener('animationend', (e) => {
      if (e.animationName === 'card-in') e.target.classList.add('shown');
    });
    if (!reduceMotion && matchMedia('(hover: hover) and (pointer: fine)').matches) enableTilt(wrap);

    wrap.addEventListener('click', (e) => {
      const info = e.target.closest('[data-info]');
      if (info) return openGame(info.dataset.info, info);
      const play = e.target.closest('[data-play]');
      if (play && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        launch(play.dataset.play, play);
      }
    });
  }

  function enableTilt(wrap) {
    wrap.addEventListener('pointermove', (e) => {
      const card = e.target.closest('.card:not(.soon):not(.dim)'); if (!card) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--ry', (x * 3).toFixed(2) + 'deg');
      card.style.setProperty('--rx', (-y * 5).toFixed(2) + 'deg');
    });
    wrap.addEventListener('pointerout', (e) => {
      const card = e.target.closest('.card');
      if (card && !card.contains(e.relatedTarget)) { card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); }
    });
  }

  /* ---------------- server status, live player counts (and waking sleeping servers) ---------------- */
  function setStatus(id, s) {
    status[id] = s;
    const el = $(`#card-${CSS.escape(id)} .status`);
    if (el) { el.dataset.s = s; el.lastElementChild.textContent = statusLabel(byId(id), s); el.title = statusLabel(byId(id), s); }
  }

  // "live": a path on the game (e.g. /live) answering {"rooms": n, "players": m} with CORS allowed.
  // It may also carry "open": rooms whose host switched on "Let anyone join", still waiting in the lobby.
  function setLive(id, data) {
    setOpenRooms(id, data && data.open);
    const el = $(`#card-${CSS.escape(id)} .live`);
    if (!el) return;
    const rooms = Math.max(0, Number(data && data.rooms) || 0);
    const players = Math.max(0, Number(data && data.players) || 0);
    if (!players) { el.hidden = true; return; }
    el.textContent = `🔥 ${players} playing` + (rooms > 1 ? ` in ${rooms} rooms` : '');
    el.hidden = false;
  }

  async function check(g) {
    if (status[g.id] !== 'online') setStatus(g.id, 'checking');
    // the waking label appears if the server takes a while (a sleeping free server wakes up on this request)
    const slow = setTimeout(() => setStatus(g.id, 'waking'), 2500);
    const ctrl = new AbortController();
    const giveUp = setTimeout(() => ctrl.abort(), onOwnServer ? 8000 : 90000);
    const base = g.url.replace(/\/$/, '');
    try {
      if (onOwnServer && g.port) {
        const r = await fetch(`/status/${encodeURIComponent(g.id)}`, { cache: 'no-store', signal: ctrl.signal });
        setStatus(g.id, r.ok ? 'online' : 'offline');
        return;
      }
      if (g.live) {
        // a real answer: the game is up, and we learn how many people are playing
        try {
          const r = await fetch(base + g.live, { cache: 'no-store', signal: ctrl.signal });
          if (r.ok) { setLive(g.id, await r.json()); setStatus(g.id, 'online'); return; }
        } catch (err) {
          if (err.name === 'AbortError') throw err; // gave up: offline
          // otherwise fall through to the plain check (e.g. the game doesn't have /live yet)
        }
      }
      // another origin without CORS: we can't read the answer, but getting one at all means the server is up
      await fetch(base + (g.health || '/'), { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
      setStatus(g.id, 'online');
    } catch {
      setStatus(g.id, 'offline');
      setLive(g.id, null);
    } finally {
      clearTimeout(slow); clearTimeout(giveUp);
    }
  }

  function checkAll() { games.forEach(check); }

  /* ---------------- open rooms: waiting rooms anyone may join ---------------- */
  const openRooms = {}; // game id -> [{room, host, players, max}]
  function setOpenRooms(id, list) {
    const clean = (Array.isArray(list) ? list : []).map((r) => ({
      room: String(r && r.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8),
      host: String(r && r.host || 'Host').slice(0, 16) || 'Host',
      players: Math.max(0, Number(r && r.players) || 0),
      max: Math.max(0, Number(r && r.max) || 0),
    })).filter((r) => r.room && (!r.max || r.players < r.max)).slice(0, 8);
    const before = JSON.stringify(openRooms[id] || []);
    openRooms[id] = clean;
    if (JSON.stringify(clean) !== before) renderOpenRooms();
  }
  let openExpanded = false;
  const OPEN_SHOW = 3; // rows shown before "Show more"
  function renderOpenRooms() {
    const list = $('#open-list');
    if (!list) return;
    const all = [];
    games.forEach((g) => (openRooms[g.id] || []).forEach((r) => all.push({ g, r })));
    const shown = openExpanded ? all : all.slice(0, OPEN_SHOW);
    $('#open-empty').hidden = all.length > 0;
    $('#open-count').textContent = all.length ? String(all.length) : '';
    $('#open-rooms').classList.toggle('has-rooms', all.length > 0);
    const more = $('#open-more');
    more.hidden = all.length <= OPEN_SHOW;
    more.textContent = openExpanded ? 'Show fewer' : `Show ${all.length - OPEN_SHOW} more`;
    list.innerHTML = shown.map(({ g, r }) => `
      <button class="open-room" type="button" data-game="${esc(g.id)}" data-room="${esc(r.room)}" style="--accent:${esc(g.accent)}"
        aria-label="Join ${esc(r.host)}'s ${esc(g.name)} room, ${r.players}${r.max ? ' of ' + r.max : ''} players">
        <img src="${esc(g.icon)}" alt="" width="36" height="36" />
        <span class="or-text"><b>${esc(r.host)}'s room</b><small>${esc(g.name)}</small></span>
        <span class="or-seats">👥 ${r.players}${r.max ? '/' + r.max : ''}</span>
        <span class="or-go">Join</span>
      </button>`).join('');
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('#open-more')) { openExpanded = !openExpanded; renderOpenRooms(); }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.open-room');
    if (b) launch(b.dataset.game, b, { room: b.dataset.room });
  });

  /* ---------------- sheets ---------------- */
  let lastFocus = null;
  function openSheet(wrap, vars) {
    lastFocus = document.activeElement;
    const sheet = $('.sheet', wrap);
    if (vars) Object.entries(vars).forEach(([k, v]) => sheet.style.setProperty(k, v));
    wrap.hidden = false;
    document.body.style.overflow = 'hidden';
    sheet.focus();
  }
  function closeSheet(wrap) {
    wrap.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeSheet(e.target.closest('.sheet-wrap'));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.sheet-wrap:not([hidden])').forEach(closeSheet);
  });

  function openGame(id) {
    const g = byId(id); if (!g) return;
    $('#sheet-body').innerHTML = `
      <div class="sheet-head">
        <img src="${esc(g.icon)}" alt="" width="84" height="84" />
        <div><h2 id="sheet-title">${esc(g.name)}</h2><p style="margin:.3em 0 0">${esc(g.tagline)}</p></div>
      </div>
      ${isDev(g) ? '<p class="dev-note">🚧 <b>In development.</b> You can play it, but it isn\'t finished yet.</p>' : ''}
      <p>${esc(g.about)}</p>
      <div class="meta"><span>👥 ${esc(g.seats)}</span><span>⏱ ${esc(g.time)}</span>${g.tags.map((t) => `<span>${esc(t)}</span>`).join('')}${(g.hints || []).map((h) => `<span class="hint">${esc(h)}</span>`).join('')}</div>
      <h3>How to play</h3>
      <ul class="howto">${g.howTo.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      ${g.screenshots.length ? `<h3>Screenshots</h3><div class="shots">${g.screenshots.map((s, i) => `<img src="${esc(s)}" alt="${esc(g.name)} screenshot ${i + 1}" loading="lazy" />`).join('')}</div>` : ''}
      <div class="sheet-cta">
        <a class="btn primary play" href="${esc(gameUrl(g))}" data-play="${esc(g.id)}">Play ${esc(label(g))} <span class="arrow">→</span></a>
      </div>`;
    // landscape screenshots (the sideways games) get a wide frame instead of the tall phone one
    document.querySelectorAll('#sheet-body .shots img').forEach((img) => {
      const mark = () => img.classList.toggle('wide', img.naturalWidth > img.naturalHeight);
      if (img.complete) mark(); else img.addEventListener('load', mark, { once: true });
    });
    openSheet($('#sheet'), { '--bg1': darkPair(g)[0], '--bg2': darkPair(g)[1], '--accent': g.accent });
  }
  $('#sheet-body').addEventListener('click', (e) => {
    const play = e.target.closest('[data-play]');
    if (play && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); launch(play.dataset.play, play); }
  });

  /* ---------------- your name (typed once, passed to every game) ---------------- */
  const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  const myName = () => cleanName(store.get('fn_name'));
  function setupName() {
    const input = $('#you-name');
    input.maxLength = NAME_MAX;
    input.value = myName();
    input.addEventListener('input', () => store.set('fn_name', cleanName(input.value)));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  }

  /* ---------------- launching a game ---------------- */
  // The room goes in the query (?room=CODE, which every game reads); the name goes in the fragment
  // (#name=…), so it never reaches a server or its logs. Games that don't read it simply ignore it.
  function launchUrl(g, room) {
    const u = new URL(gameUrl(g));
    if (room) u.searchParams.set('room', room);
    const name = myName();
    if (name) u.hash = 'name=' + encodeURIComponent(name);
    return u.toString();
  }

  function launch(id, fromEl, { room } = {}) {
    const g = byId(id); if (!g) return;
    const url = launchUrl(g, room);
    store.set('fn_last', JSON.stringify({ id: g.id, at: Date.now() }));
    const el = $('#launch');
    const r = fromEl.getBoundingClientRect();
    el.style.setProperty('--x', r.left + r.width / 2 + 'px');
    el.style.setProperty('--y', r.top + r.height / 2 + 'px');
    el.style.setProperty('--bg1', darkPair(g)[0]);
    el.style.setProperty('--bg2', darkPair(g)[1]);
    el.style.setProperty('--accent', g.accent);
    $('#launch-icon').src = g.icon;
    $('#launch-title').textContent = room ? `Joining room ${room}` : `Opening ${g.name}`;
    $('#launch-note').textContent = status[g.id] !== 'online' ? 'Waking up the game server. This can take a moment…'
      : room ? `${g.name}: your friends are waiting!`
      : isDev(g) ? 'Still in development: things may change or break. Have fun testing!' : 'Get your friends ready!';
    el.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
    setTimeout(() => { location.href = url; }, reduceMotion ? 50 : 650);
  }
  // coming back with the browser's Back button restores the page from cache: hide the overlay again
  addEventListener('pageshow', (e) => {
    if (e.persisted) { const el = $('#launch'); el.classList.remove('open'); el.hidden = true; checkAll(); showContinue(); }
  });

  /* ---------------- continue your last game ---------------- */
  function showContinue() {
    const btn = $('#continue-btn');
    const last = lastPlayed();
    const g = last && byId(last.id);
    btn.hidden = !g;
    if (!g) return;
    btn.innerHTML = `<img src="${esc(g.icon)}" alt="" width="26" height="26" /> Continue: ${esc(label(g))}`;
    btn.style.setProperty('--accent', g.accent);
    btn.onclick = () => launch(g.id, btn);
  }

  /* ---------------- join a friend's game ---------------- */
  let joinGame = null; // chosen game id
  const CODE_RE = /^[A-Z0-9]{3,10}$/;

  // An invite link someone pasted: which game is it, and which room?
  function parseInvite(text) {
    let u;
    try { u = new URL(text.trim()); } catch { return null; }
    const g = games.find((x) => { try { return new URL(x.url).host === u.host; } catch { return false; } });
    if (!g) return null;
    const room = (u.searchParams.get('room') || '').toUpperCase();
    return { g, room };
  }

  function updateJoin() {
    const raw = $('#join-code').value;
    const invite = /^https?:\/\//i.test(raw.trim()) ? parseInvite(raw) : null;
    if (invite) { joinGame = invite.g.id; }
    document.querySelectorAll('#join-games [data-g]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.g === joinGame)));
    const code = invite ? invite.room : raw.trim().toUpperCase();
    const ok = !!joinGame && CODE_RE.test(code);
    const note = $('#join-note');
    if (/^https?:\/\//i.test(raw.trim()) && !invite) note.textContent = "That link isn't one of our games.";
    else if (invite && !invite.room) note.textContent = `That's a ${invite.g.name} link without a room code.`;
    else if (!joinGame && raw.trim()) note.textContent = 'Now pick the game your friend is playing.';
    else note.textContent = '';
    $('#join-go').disabled = !ok;
    return ok ? { id: joinGame, room: code } : null;
  }

  function setupJoin() {
    $('#join-games').innerHTML = games.map((g) => `
      <button type="button" role="radio" aria-checked="false" data-g="${esc(g.id)}" style="--accent:${esc(g.accent)}">
        <img src="${esc(g.icon)}" alt="" width="40" height="40" /><span>${esc(label(g))}</span>
      </button>`).join('');
    $('#join-games').addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]'); if (!b) return;
      joinGame = b.dataset.g;
      updateJoin();
    });
    $('#join-code').addEventListener('input', updateJoin);
    $('#join-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const j = updateJoin();
      if (j) launch(j.id, $('#join-go'), { room: j.room });
    });
    $('#join-btn').addEventListener('click', () => {
      joinGame = null;
      $('#join-code').value = '';
      updateJoin();
      openSheet($('#join'));
      setTimeout(() => $('#join-code').focus(), 50);
    });
  }

  /* ---------------- share + install ---------------- */
  let qrLoaded = null;
  function loadQR() {
    qrLoaded ??= new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
    return qrLoaded;
  }
  const pageUrl = () => location.origin + location.pathname;

  $('#share-btn').addEventListener('click', async () => {
    $('#share-url').textContent = pageUrl().replace(/^https?:\/\//, '');
    openSheet($('#share'));
    try {
      await loadQR();
      const qr = window.qrcode(0, 'M');
      qr.addData(pageUrl()); qr.make();
      $('#qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
    } catch {
      $('#qr').textContent = 'QR code needs an internet connection.';
    }
  });
  $('#copy-btn').addEventListener('click', async () => {
    const url = pageUrl();
    if (navigator.share) {
      try { await navigator.share({ title: "Friend's Night", text: 'Game night! Pick a game:', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); toast('Link copied!'); } catch { toast(url); }
  });

  let installEvt = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#install-btn').hidden = false; });
  $('#install-btn').addEventListener('click', async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice;
    installEvt = null; $('#install-btn').hidden = true;
  });

  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ---------------- visitor counts (Cloudflare Web Analytics: free, no cookies) ---------------- */
  function startAnalytics(token) {
    if (!token || !/^[a-f0-9]{16,64}$/i.test(token) || location.protocol !== 'https:') return;
    const s = document.createElement('script');
    s.defer = true;
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token }));
    document.head.appendChild(s);
  }

  /* ---------------- start ---------------- */
  buildSky();
  setupName();
  fetch('games.json', { cache: 'no-cache' })
    .then((r) => r.json())
    .then((data) => {
      games = data.games;
      sections = data.sections || [];
      onOwnServer = data.hosting === 'own-server' && location.protocol === 'https:' && !/^(localhost|127\.|\[::1\])/.test(host);
      buildChips();
      renderCards();
      setupJoin();
      showContinue();
      startAnalytics(data.analyticsToken);
      checkAll();
      // keep the lights (and player counts) honest while the page is open
      setInterval(() => { if (!document.hidden) checkAll(); }, 30000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) checkAll(); });
    })
    .catch(() => {
      $('#games').innerHTML = '<p style="text-align:center;color:var(--ink-soft)">Couldn\'t load the games list. Check your connection and refresh.</p>';
    });

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
