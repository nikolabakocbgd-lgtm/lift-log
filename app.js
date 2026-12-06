'use strict';

/* ---------- helpers ---------- */
const KEY = 'liftlog.v1';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const REST_OPTIONS = [60, 90, 120, 150, 180, 240];
const STEP_OPTIONS = [0.5, 1, 1.25, 2, 2.5, 4, 5, 8, 10];

const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
const today = () => ymd(new Date());
const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
function ago(s) {
  const n = daysBetween(s, today());
  if (n === 0) return 'today';
  if (n === 1) return 'yesterday';
  if (n < 0) return 'in ' + -n + ' days';
  if (n < 14) return n + ' days ago';
  if (n < 60) return Math.round(n / 7) + ' weeks ago';
  return Math.round(n / 30) + ' months ago';
}
function fmtDate(s, long) {
  const d = parseYmd(s);
  const yr = d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '';
  return (long ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] : DOW[d.getDay()]) + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + yr;
}
const num = v => { const f = parseFloat(String(v).replace(',', '.')); return isNaN(f) ? null : f; };
const fmtW = w => (w == null ? '' : String(Math.round(w * 100) / 100));
const wLabel = w => (w === 0 ? 'BW' : fmtW(w));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtClock = s => Math.floor(s / 60) + ':' + pad(s % 60);

/* ---------- state ---------- */
let S = load();
const ui = { tab: 'train', stack: [], open: null, w: {}, sheet: null, hist: 'sessions' };

function load() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY));
    if (j && j.v) return j;
  } catch (e) { /* fall through to seed */ }
  const s = buildSeed();
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { alert('Could not save: ' + e.message); }
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const exOf = id => S.exercises.find(e => e.id === id);
const wkOf = id => S.workouts.find(w => w.id === id);
const sessOf = id => S.sessions.find(s => s.id === id);
const sessName = s => (wkOf(s.workout) ? wkOf(s.workout).name : 'Workout');
const sortedSessions = () => [...S.sessions].sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
const activeSession = () => (S.active ? sessOf(S.active) : null);

function lastFor(exId, skipId) {
  for (const s of sortedSessions()) {
    if (s.id === skipId) continue;
    const sets = s.sets.filter(x => x.ex === exId);
    if (sets.length) return { s, sets };
  }
  return null;
}
function lastWorkoutDate(wid) {
  let best = null;
  for (const s of S.sessions) if (s.workout === wid && s.sets.length && (!best || s.date > best)) best = s.date;
  return best;
}
function upNext() {
  let pick = null, pickDate = null;
  for (const w of S.workouts) {
    const d = lastWorkoutDate(w.id);
    if (!d) return w.id;
    if (!pickDate || d < pickDate) { pick = w.id; pickDate = d; }
  }
  return pick;
}
// "20 × 14 · 10 · 7" grouped by weight
function setsText(sets) {
  const parts = [];
  let cur = null;
  for (const x of sets) {
    if (!cur || cur.w !== x.w) { cur = { w: x.w, r: [] }; parts.push(cur); }
    cur.r.push(x.r == null ? '?' : x.r);
  }
  return '<span class="st">' + parts.map(p => `<b>${wLabel(p.w)}</b><i>×</i>${p.r.join('<i>·</i>')}`).join('<span class="gap"></span>') + '</span>';
}
function sessionExercises(s) {
  const w = wkOf(s.workout);
  const ids = [...(w ? w.exercises : [])];
  for (const id of s.extra || []) if (!ids.includes(id)) ids.push(id);
  for (const x of s.sets) if (!ids.includes(x.ex)) ids.push(x.ex);
  return ids.filter(exOf);
}
const wKey = (s, id) => s.id + ':' + id;
function curW(s, id) {
  const k = wKey(s, id);
  if (ui.w[k] != null) return ui.w[k];
  const mine = s.sets.filter(x => x.ex === id);
  if (mine.length) return mine[mine.length - 1].w;
  const l = lastFor(id, s.id);
  return l ? l.sets[0].w : '';
}

/* ---------- icons ---------- */
const ICON = {
  train: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>',
  history: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  body: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M8 10.5a5.5 5.5 0 0 1 8 0M12 10.5l1.6-2.2"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

/* ---------- views ---------- */
function backHeader(title, sub, right = '') {
  return `<header class="hd">
    <div class="hd-row"><button class="back" data-a="back">${ICON.back}<span>Back</span></button>${right}</div>
    <h1>${title}</h1>${sub ? `<div class="hd-sub">${sub}</div>` : ''}
  </header>`;
}

function viewTrain() {
  const next = upNext();
  const cards = S.workouts.map(w => {
    const d = lastWorkoutDate(w.id);
    const names = w.exercises.map(id => exOf(id)).filter(Boolean).map(e => e.name);
    return `<button class="wk ${w.id === next ? 'next' : ''}" data-a="start" data-id="${w.id}">
      <div class="wk-top"><span class="wk-name">${esc(w.name)}</span>${w.id === next ? '<span class="tag">Up next</span>' : ''}</div>
      <div class="wk-meta">${d ? fmtDate(d) + ' · ' + ago(d) : 'Not done yet'}</div>
      <div class="wk-ex">${esc(names.join(' · ')) || 'No exercises yet'}</div>
    </button>`;
  }).join('');
  return `<header class="hd"><div class="hd-sub">${fmtDate(today(), true)}</div><h1>Train</h1></header>
    ${backupNudge()}
    <div class="stack">${cards}</div>
    <button class="ghost-btn" data-a="start" data-id="">+ Empty workout</button>`;
}

function backupNudge() {
  const own = S.sessions.some(s => !s.imported);
  if (!own) return '';
  if (S.lastExport && daysBetween(S.lastExport, today()) < 14) return '';
  return `<button class="nudge" data-a="export"><span>Back up your log</span><small>${S.lastExport ? 'Last backup ' + ago(S.lastExport) : 'Never backed up'}</small></button>`;
}

function viewSession(s) {
  const ids = sessionExercises(s);
  const done = ids.filter(id => s.sets.some(x => x.ex === id)).length;
  const dateLabel = s.date === today() ? 'Today' : fmtDate(s.date);
  return `<header class="hd">
      <div class="hd-row">
        <label class="pill">${dateLabel}${ICON.down}<input type="date" data-ch="sessDate" value="${s.date}"></label>
        <button class="btn acc sm" data-a="finish">Finish</button>
      </div>
      <h1>${esc(sessName(s))}</h1>
      <div class="hd-sub">${done} of ${ids.length} exercises · ${s.sets.length} sets</div>
    </header>
    <div class="stack">${ids.map(id => exCard(s, id)).join('')}</div>
    <button class="ghost-btn" data-a="addExSheet" data-ctx="session">+ Add exercise</button>
    <button class="link danger center" data-a="discard">Discard workout</button>`;
}

function exCard(s, id) {
  const ex = exOf(id);
  const mine = [];
  s.sets.forEach((x, i) => { if (x.ex === id) mine.push({ ...x, i }); });
  const last = lastFor(id, s.id);
  const open = ui.open === id;
  const lastLine = last
    ? `<span class="when">${ago(last.s.date)}</span>${setsText(last.sets)}`
    : '<span class="when">No history yet</span>';

  const chips = mine.length
    ? `<div class="chips">${mine.map((x, k) => `<button class="chip" data-a="editSet" data-i="${x.i}"><b>${x.r == null ? '?' : x.r}</b><small>${wLabel(x.w)}</small></button>`).join('')}</div>`
    : '';

  let body = '';
  if (open) {
    const w = curW(s, id);
    const n = mine.length;
    const lastSet = last && last.sets[n];
    const hint = lastSet ? lastSet.r : (n ? mine[n - 1].r : null);
    let reps = '';
    for (let r = 1; r <= 30; r++) reps += `<button class="rep ${r === hint ? 'hint' : ''}" data-a="addSet" data-r="${r}">${r}</button>`;
    body = `<div class="ex-body">
      ${ex.note ? `<div class="note">${esc(ex.note)}</div>` : ''}
      <div class="wt">
        <button class="step" data-a="wStep" data-d="-1" data-id="${id}">−</button>
        <label class="wt-mid"><input class="wt-in" data-in="weight" data-id="${id}" inputmode="decimal" value="${esc(String(w))}" placeholder="0" autocomplete="off"><span>kg</span></label>
        <button class="step" data-a="wStep" data-d="1" data-id="${id}">+</button>
      </div>
      <div class="reps-label">Set ${n + 1}${lastSet ? ` <span>· last time ${wLabel(lastSet.w)} × ${lastSet.r == null ? '?' : lastSet.r}</span>` : ''}</div>
      <div class="reps">${reps}<button class="rep q" data-a="addSet" data-r="?">?</button></div>
      <div class="ex-actions">
        <button class="link" data-a="exView" data-id="${id}">Full history</button>
        ${(s.extra || []).includes(id) && !mine.length ? `<button class="link" data-a="dropExtra" data-id="${id}">Remove</button>` : ''}
      </div>
    </div>`;
  }

  return `<div class="ex ${open ? 'open' : ''} ${mine.length ? 'done' : ''}" data-ex="${id}">
    <button class="ex-head" data-a="toggleEx" data-id="${id}">
      <div class="ex-title"><span class="ex-name">${esc(ex.name)}</span>${mine.length ? `<span class="ok">${ICON.check}</span>` : ''}</div>
      <div class="ex-last">${lastLine}</div>
    </button>
    ${chips}
    ${body}
  </div>`;
}

function viewHistory() {
  const seg = `<div class="seg">
    <button class="${ui.hist === 'sessions' ? 'on' : ''}" data-a="hist" data-m="sessions">Workouts</button>
    <button class="${ui.hist === 'exercises' ? 'on' : ''}" data-a="hist" data-m="exercises">Exercises</button>
  </div>`;
  let body = '';
  if (ui.hist === 'sessions') {
    const list = sortedSessions().filter(s => s.sets.length && s.id !== S.active);
    let month = '';
    for (const s of list) {
      const d = parseYmd(s.date);
      const m = MONTH[d.getMonth()] + ' ' + d.getFullYear();
      if (m !== month) { if (month) body += '</div>'; month = m; body += `<div class="sec">${m}</div><div class="list">`; }
      const nEx = new Set(s.sets.map(x => x.ex)).size;
      body += `<button class="row" data-a="sessView" data-id="${s.id}">
        <div class="datebox"><b>${d.getDate()}</b><small>${DOW[d.getDay()]}</small></div>
        <div class="row-main"><div class="row-title">${esc(sessName(s))}</div><div class="row-sub">${nEx} exercises · ${s.sets.length} sets${s.imported ? ' · est. date' : ''}</div></div>
        <span class="chev">${ICON.chev}</span></button>`;
    }
    if (month) body += '</div>';
    else body = '<p class="empty">No workouts yet.</p>';
  } else {
    const rows = S.exercises.map(e => ({ e, l: lastFor(e.id) }))
      .sort((a, b) => (b.l ? b.l.s.date : '').localeCompare(a.l ? a.l.s.date : '') || a.e.name.localeCompare(b.e.name));
    body = `<div class="list mt">${rows.map(({ e, l }) => `<button class="row" data-a="exView" data-id="${e.id}">
      <div class="row-main"><div class="row-title">${esc(e.name)}</div><div class="row-sub">${l ? fmtDate(l.s.date) + ' · ' : ''}${l ? setsText(l.sets) : 'No history'}</div></div>
      <span class="chev">${ICON.chev}</span></button>`).join('')}</div>`;
  }
  return `<header class="hd"><h1>History</h1></header>${seg}${body}`;
}

function viewSess(v) {
  const s = sessOf(v.id);
  if (!s) return backHeader('Not found');
  const ids = [...new Set(s.sets.map(x => x.ex))];
  const rows = ids.map(id => {
    const e = exOf(id);
    return `<button class="row" data-a="exView" data-id="${id}"><div class="row-main"><div class="row-title">${esc(e ? e.name : 'Deleted exercise')}</div><div class="row-sub">${setsText(s.sets.filter(x => x.ex === id))}</div></div><span class="chev">${ICON.chev}</span></button>`;
  }).join('');
  return backHeader(esc(sessName(s)), fmtDate(s.date, true) + (s.imported ? ' · estimated date from old notes' : ''))
    + `<div class="list">${rows}</div>
    <div class="btn-row"><button class="btn" data-a="editSess" data-id="${s.id}">Edit</button><button class="btn danger-soft" data-a="delSess" data-id="${s.id}">Delete</button></div>`;
}

function viewEx(v) {
  const e = exOf(v.id);
  if (!e) return backHeader('Not found');
  const hist = sortedSessions().map(s => ({ s, sets: s.sets.filter(x => x.ex === e.id) })).filter(h => h.sets.length);
  const best = hist.length ? Math.max(...hist.flatMap(h => h.sets.map(x => x.w))) : null;
  const pts = hist.slice().reverse().map(h => ({ d: h.s.date, y: Math.max(...h.sets.map(x => x.w)) }));
  const stats = `<div class="stats">
    <div><small>Top weight</small><b>${best == null ? '–' : wLabel(best)}<span>${best ? ' kg' : ''}</span></b></div>
    <div><small>Sessions</small><b>${hist.length}</b></div>
    <div><small>Last done</small><b class="sm">${hist.length ? ago(hist[0].s.date) : '–'}</b></div>
  </div>`;
  const rows = hist.map(h => `<div class="row static"><div class="row-main"><div class="row-sub top">${fmtDate(h.s.date)}${h.s.imported ? ' · est.' : ''}</div><div class="row-title">${setsText(h.sets)}</div></div></div>`).join('');
  return backHeader(esc(e.name), e.note ? esc(e.note) : '', `<button class="link" data-a="exEdit" data-id="${e.id}">Edit</button>`)
    + stats
    + (pts.length > 1 ? `<div class="card chart-card"><div class="chart-title">Top weight per session</div>${lineChart(pts, 'kg')}</div>` : '')
    + (rows ? `<div class="sec">All sessions</div><div class="list">${rows}</div>` : '<p class="empty">No sets logged yet.</p>');
}

function lineChart(pts, unit) {
  const W = 340, H = 150, L = 34, R = 10, T = 12, B = 22;
  const ys = pts.map(p => p.y);
  const dMin = Math.min(...ys), dMax = Math.max(...ys);
  let lo = dMin, hi = dMax;
  if (hi === lo) { lo -= 1; hi += 1; }
  const padY = (hi - lo) * 0.15; lo -= padY; hi += padY;
  const x = i => L + (pts.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (pts.length - 1));
  const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.y).toFixed(1)).join(' ');
  const area = line + ` L${x(pts.length - 1).toFixed(1)} ${H - B} L${x(0).toFixed(1)} ${H - B} Z`;
  const grid = [...new Set([dMin, dMax])].map(v =>
    `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 6}" y="${y(v) + 3.5}" class="yl">${fmtW(v)}</text>`
  ).join('');
  const first = parseYmd(pts[0].d), last = parseYmd(pts[pts.length - 1].d);
  const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.y)}" r="${i === pts.length - 1 ? 3.6 : 2.2}" class="${i === pts.length - 1 ? 'dl' : 'd'}"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".22"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>
    ${grid}<path d="${area}" fill="url(#fade)"/><path d="${line}" class="ln"/>${dots}
    <text x="${L}" y="${H - 5}" class="xl">${first.getDate()} ${MON[first.getMonth()]}</text>
    <text x="${W - R}" y="${H - 5}" class="xl" text-anchor="end">${last.getDate()} ${MON[last.getMonth()]}</text>
  </svg>`;
}

function viewBody() {
  const list = [...S.body].sort((a, b) => b.date.localeCompare(a.date));
  const latest = list[0];
  let delta = '';
  if (latest) {
    const ref = list.find(b => daysBetween(b.date, latest.date) >= 7);
    if (ref) {
      const dv = Math.round((latest.kg - ref.kg) * 10) / 10;
      delta = `<div class="delta">${dv > 0 ? '+' : ''}${dv} kg since ${fmtDate(ref.date)}</div>`;
    }
  }
  const pts = list.slice(0, 60).reverse().map(b => ({ d: b.date, y: b.kg }));
  return `<header class="hd"><h1>Body</h1></header>
    <div class="card bw-card">
      <div class="bw-now"><b>${latest ? fmtW(latest.kg) : '–'}</b><span>kg</span></div>
      ${latest ? `<div class="hd-sub">${fmtDate(latest.date)}</div>` : '<div class="hd-sub">Log your first weigh-in</div>'}
      ${delta}
      <div class="bw-in">
        <input id="bw" inputmode="decimal" placeholder="${latest ? fmtW(latest.kg) : 'Weight'}" data-enter="logBw" autocomplete="off">
        <button class="btn acc" data-a="logBw">Log today</button>
      </div>
    </div>
    ${pts.length > 1 ? `<div class="card chart-card">${lineChart(pts, 'kg')}</div>` : ''}
    ${list.length ? `<div class="sec">Entries</div><div class="list">${list.map(b => `<div class="row static"><div class="row-main"><div class="row-title">${fmtW(b.kg)} kg</div><div class="row-sub">${fmtDate(b.date)}</div></div><button class="icon-btn" data-a="delBw" data-d="${b.date}">${ICON.x}</button></div>`).join('')}</div>` : ''}`;
}

function viewMore() {
  return `<header class="hd"><h1>More</h1></header>
    <div class="sec">Workouts</div>
    <div class="list">${S.workouts.map(w => `<button class="row" data-a="wkView" data-id="${w.id}"><div class="row-main"><div class="row-title">${esc(w.name)}</div><div class="row-sub">${w.exercises.length} exercises</div></div><span class="chev">${ICON.chev}</span></button>`).join('')}
      <button class="row add" data-a="newWk">+ New workout</button></div>
    <div class="sec">Exercises</div>
    <div class="list"><button class="row" data-a="exList"><div class="row-main"><div class="row-title">All exercises</div><div class="row-sub">${S.exercises.length} in your library</div></div><span class="chev">${ICON.chev}</span></button></div>
    <div class="sec">Rest timer</div>
    <div class="opts">${REST_OPTIONS.map(r => `<button class="opt ${S.settings.rest === r ? 'on' : ''}" data-a="setRest" data-r="${r}">${fmtClock(r)}</button>`).join('')}</div>
    <div class="sec">Backup</div>
    <div class="list">
      <button class="row" data-a="export"><div class="row-main"><div class="row-title">Export backup</div><div class="row-sub">${S.lastExport ? 'Last backup ' + fmtDate(S.lastExport) : 'Never backed up'}</div></div></button>
      <label class="row"><div class="row-main"><div class="row-title">Restore from backup</div><div class="row-sub">Replaces everything on this phone</div></div><input type="file" accept="application/json,.json" data-ch="import" hidden></label>
    </div>
    <p class="foot">Your log is stored only on this iPhone. Export a backup now and then (save it to Files or iCloud Drive).</p>`;
}

function viewWk(v) {
  const w = wkOf(v.id);
  if (!w) return backHeader('Not found');
  const rows = w.exercises.map((id, i) => {
    const e = exOf(id);
    if (!e) return '';
    return `<div class="row static"><div class="row-main"><div class="row-title">${esc(e.name)}</div></div>
      <button class="icon-btn" data-a="wkMove" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
      <button class="icon-btn" data-a="wkMove" data-i="${i}" data-d="1" ${i === w.exercises.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
      <button class="icon-btn" data-a="wkRemove" data-i="${i}">${ICON.x}</button></div>`;
  }).join('');
  return backHeader(esc(w.name), 'Exercises show up in this order when you train.')
    + `<div class="sec">Name</div><input class="field" data-ch="wkName" value="${esc(w.name)}">
    <div class="sec">Exercises</div>
    <div class="list">${rows}<button class="row add" data-a="addExSheet" data-ctx="workout">+ Add exercise</button></div>
    <p class="foot">Rotate variations by keeping them all here. You only log the ones you do that day; the rest just stay empty. Removing an exercise from a workout keeps its history.</p>
    <button class="link danger center" data-a="delWk">Delete workout</button>`;
}

function viewExList() {
  const list = [...S.exercises].sort((a, b) => a.name.localeCompare(b.name));
  return backHeader('Exercises', `${list.length} exercises`)
    + `<div class="list">${list.map(e => {
      const inW = S.workouts.filter(w => w.exercises.includes(e.id)).map(w => w.name);
      return `<button class="row" data-a="exView" data-id="${e.id}"><div class="row-main"><div class="row-title">${esc(e.name)}</div><div class="row-sub">${inW.length ? esc(inW.join(', ')) : 'Not in a workout'}</div></div><span class="chev">${ICON.chev}</span></button>`;
    }).join('')}<button class="row add" data-a="addExSheet" data-ctx="library">+ New exercise</button></div>`;
}

const VIEWS = { sess: viewSess, ex: viewEx, wk: viewWk, exList: viewExList };
const TABS = { train: () => (activeSession() ? viewSession(activeSession()) : viewTrain()), history: viewHistory, body: viewBody, more: viewMore };

/* ---------- sheets ---------- */
function repGrid(action, cur) {
  let h = '';
  for (let r = 1; r <= 30; r++) h += `<button class="rep ${r === cur ? 'on' : ''}" data-a="${action}" data-r="${r}">${r}</button>`;
  return `<div class="rep-grid">${h}<button class="rep q ${cur === null ? 'on' : ''}" data-a="${action}" data-r="?">?</button></div>`;
}

const SHEETS = {
  set(sh) {
    const s = sessOf(sh.sid);
    const x = s && s.sets[sh.i];
    if (!x) return '';
    const e = exOf(x.ex);
    const k = s.sets.filter((y, j) => y.ex === x.ex && j <= sh.i).length;
    return `<div class="sheet-h"><div><div class="hd-sub">Set ${k}</div><h2>${esc(e.name)}</h2></div><button class="btn sm" data-a="closeSheet">Done</button></div>
      <div class="wt">
        <button class="step" data-a="setW" data-d="-1">−</button>
        <label class="wt-mid"><input class="wt-in" data-in="setWeight" inputmode="decimal" value="${fmtW(x.w)}"><span>kg</span></label>
        <button class="step" data-a="setW" data-d="1">+</button>
      </div>
      <div class="reps-label">Reps</div>
      ${repGrid('setR', x.r)}
      <button class="btn danger-soft block" data-a="delSet">Delete set</button>`;
  },
  addEx(sh) {
    const ctxName = sh.ctx === 'session' ? sessName(activeSession()) : sh.ctx === 'workout' ? wkOf(sh.wid).name : '';
    return `<div class="sheet-h"><h2>${sh.ctx === 'library' ? 'New exercise' : 'Add exercise'}</h2><button class="btn sm" data-a="closeSheet">Close</button></div>
      <input class="field" data-in="q" placeholder="${sh.ctx === 'library' ? 'Exercise name' : 'Search or type a new name'}" value="${esc(sh.q)}" autocomplete="off" data-enter="createEx">
      ${sh.ctx === 'session' && wkOf(activeSession().workout) ? `<button class="toggle ${sh.keep ? 'on' : ''}" data-a="toggleKeep"><span class="box">${ICON.check}</span>Also add to ${esc(ctxName)} for next time</button>` : ''}
      <div class="sheet-list">${addExList(sh)}</div>`;
  },
  exEdit(sh) {
    const e = exOf(sh.id);
    if (!e) return '';
    const count = S.sessions.reduce((n, s) => n + s.sets.filter(x => x.ex === e.id).length, 0);
    return `<div class="sheet-h"><h2>Edit exercise</h2><button class="btn sm" data-a="closeSheet">Done</button></div>
      <div class="sec">Name</div><input class="field" data-ch="exName" value="${esc(e.name)}">
      <div class="sec">+ / − step</div>
      <div class="opts">${STEP_OPTIONS.map(v => `<button class="opt ${e.step === v ? 'on' : ''}" data-a="exStep" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="sec">Note</div><input class="field" data-ch="exNote" value="${esc(e.note || '')}" placeholder="e.g. seat 5, half-way range">
      <button class="btn danger-soft block" data-a="delEx">Delete exercise${count ? ` and its ${count} sets` : ''}</button>`;
  },
};

function addExList(sh) {
  const q = sh.q.trim().toLowerCase();
  let exclude = [];
  if (sh.ctx === 'session') exclude = sessionExercises(activeSession());
  if (sh.ctx === 'workout') exclude = wkOf(sh.wid).exercises;
  const list = sh.ctx === 'library' ? [] : S.exercises
    .filter(e => !exclude.includes(e.id) && (!q || e.name.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const exact = S.exercises.some(e => e.name.toLowerCase() === q);
  let h = '';
  if (q && !exact) h += `<button class="row add" data-a="createEx">+ Create “${esc(sh.q.trim())}”</button>`;
  h += list.map(e => `<button class="row" data-a="pickEx" data-id="${e.id}"><div class="row-main"><div class="row-title">${esc(e.name)}</div></div></button>`).join('');
  if (!h) h = `<p class="empty">${sh.ctx === 'library' ? 'Type a name above.' : q ? 'Already in this list.' : 'All exercises are already here.'}</p>`;
  return `<div class="list">${h}</div>`;
}

/* ---------- render ---------- */
function render() {
  const top = ui.stack[ui.stack.length - 1];
  $('#app').innerHTML = top ? VIEWS[top.v](top) : TABS[ui.tab]();
  $('#tabs').innerHTML = [['train', 'Train'], ['history', 'History'], ['body', 'Body'], ['more', 'More']]
    .map(([k, l]) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-a="tab" data-t="${k}">${ICON[k]}<span>${l}</span>${k === 'train' && S.active ? '<i class="live"></i>' : ''}</button>`).join('');
  renderSheet();
  centerReps();
  tickTimer();
}
function renderSheet() {
  const el = $('#sheet');
  if (!ui.sheet) { el.innerHTML = ''; el.className = ''; return; }
  const wasOpen = el.className === 'open';
  el.className = 'open';
  el.innerHTML = `<div class="backdrop" data-a="closeSheet"></div><div class="panel ${wasOpen ? '' : 'enter'}">${SHEETS[ui.sheet.t](ui.sheet)}</div>`;
}
function centerReps() {
  document.querySelectorAll('.reps').forEach(row => {
    const h = row.querySelector('.hint') || row.children[7];
    if (h) row.scrollLeft = h.offsetLeft - row.clientWidth / 2 + h.offsetWidth / 2;
  });
}
function go(view) { ui.stack.push(view); ui.sheet = null; render(); window.scrollTo(0, 0); }
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'show';
  clearTimeout(toast.h);
  toast.h = setTimeout(() => (t.className = ''), 1800);
}

/* ---------- rest timer ---------- */
let AC = null;
function unlockAudio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
  if (AC.state === 'suspended') AC.resume();
}
function beep() {
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  if (!AC) return;
  const t0 = AC.currentTime;
  [0, 0.22, 0.44].forEach(o => {
    const osc = AC.createOscillator(), g = AC.createGain();
    osc.frequency.value = 880;
    osc.connect(g); g.connect(AC.destination);
    g.gain.setValueAtTime(0.0001, t0 + o);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + o + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o + 0.16);
    osc.start(t0 + o); osc.stop(t0 + o + 0.18);
  });
}
function startTimer() { S.timer = { end: Date.now() + S.settings.rest * 1000, dur: S.settings.rest, done: false }; }
function tickTimer() {
  const el = $('#timer');
  const t = S.timer;
  if (!t) { el.hidden = true; document.body.classList.remove('has-timer'); return; }
  const left = Math.ceil((t.end - Date.now()) / 1000);
  if (left <= 0 && !t.done) { t.done = true; save(); beep(); }
  if (left < -600) { S.timer = null; save(); return tickTimer(); }
  el.hidden = false;
  document.body.classList.add('has-timer');
  el.classList.toggle('over', left <= 0);
  $('.t-time', el).textContent = left > 0 ? fmtClock(left) : '+' + fmtClock(-left);
  $('.t-lab', el).textContent = left > 0 ? 'Rest' : 'Go';
  $('.t-bar i', el).style.width = Math.max(0, Math.min(100, (1 - left / t.dur) * 100)) + '%';
}
setInterval(tickTimer, 250);

/* ---------- actions ---------- */
const A = {
  tab(el) { ui.tab = el.dataset.t; ui.stack = []; ui.sheet = null; render(); window.scrollTo(0, 0); },
  back() { ui.stack.pop(); render(); window.scrollTo(0, 0); },
  hist(el) { ui.hist = el.dataset.m; render(); },

  start(el) {
    const wid = el.dataset.id || null;
    const s = { id: uid(), date: today(), workout: wid, sets: [], extra: [], created: Date.now() };
    S.sessions.push(s);
    S.active = s.id;
    ui.w = {};
    const ids = sessionExercises(s);
    ui.open = ids[0] || null;
    save(); render(); window.scrollTo(0, 0);
  },
  toggleEx(el) {
    const id = el.dataset.id;
    ui.open = ui.open === id ? null : id;
    render();
    if (ui.open) {
      const c = document.querySelector(`.ex[data-ex="${id}"]`);
      if (c) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  },
  wStep(el) {
    const s = activeSession(), id = el.dataset.id, e = exOf(id);
    const v = Math.max(0, (num(curW(s, id)) || 0) + Number(el.dataset.d) * (e.step || 2.5));
    ui.w[wKey(s, id)] = Math.round(v * 100) / 100;
    render();
  },
  addSet(el) {
    const s = activeSession(), id = ui.open;
    if (!s || !id) return;
    const r = el.dataset.r === '?' ? null : Number(el.dataset.r);
    const w = num(curW(s, id));
    s.sets.push({ ex: id, w: w == null ? 0 : w, r, t: Date.now() });
    ui.w[wKey(s, id)] = w == null ? 0 : w;
    startTimer();
    save(); render();
  },
  editSet(el) { ui.sheet = { t: 'set', sid: S.active, i: Number(el.dataset.i) }; render(); },
  setW(el) {
    const s = sessOf(ui.sheet.sid), x = s.sets[ui.sheet.i], e = exOf(x.ex);
    x.w = Math.max(0, Math.round((x.w + Number(el.dataset.d) * (e.step || 2.5)) * 100) / 100);
    save(); render();
  },
  setR(el) {
    const s = sessOf(ui.sheet.sid);
    s.sets[ui.sheet.i].r = el.dataset.r === '?' ? null : Number(el.dataset.r);
    save(); render();
  },
  delSet() {
    const s = sessOf(ui.sheet.sid);
    s.sets.splice(ui.sheet.i, 1);
    ui.sheet = null; save(); render();
  },
  closeSheet() { ui.sheet = null; render(); },
  dropExtra(el) {
    const s = activeSession();
    s.extra = (s.extra || []).filter(id => id !== el.dataset.id);
    ui.open = null; save(); render();
  },
  finish() {
    const s = activeSession();
    if (s && !s.sets.length) S.sessions = S.sessions.filter(x => x !== s);
    S.active = null; S.timer = null; ui.open = null; ui.w = {};
    save(); render(); window.scrollTo(0, 0);
    if (s && s.sets.length) toast('Workout saved');
  },
  discard() {
    const s = activeSession();
    if (s.sets.length && !confirm(`Discard this workout and its ${s.sets.length} sets?`)) return;
    S.sessions = S.sessions.filter(x => x !== s);
    S.active = null; S.timer = null; ui.open = null;
    save(); render(); window.scrollTo(0, 0);
  },

  addExSheet(el) {
    const ctx = el.dataset.ctx;
    const top = ui.stack[ui.stack.length - 1];
    ui.sheet = { t: 'addEx', ctx, q: '', keep: false, wid: ctx === 'workout' ? top.id : null };
    render();
    if (ctx === 'library') setTimeout(() => { const i = $('#sheet .field'); if (i) i.focus(); }, 60);
  },
  toggleKeep() { ui.sheet.keep = !ui.sheet.keep; render(); },
  pickEx(el) { addExTo(el.dataset.id); },
  createEx() {
    const name = ui.sheet.q.trim();
    if (!name) return;
    const existing = S.exercises.find(e => e.name.toLowerCase() === name.toLowerCase());
    if (existing) return addExTo(existing.id);
    const e = { id: uid(), name, step: 2.5, note: '' };
    S.exercises.push(e);
    addExTo(e.id);
  },

  sessView(el) { go({ v: 'sess', id: el.dataset.id }); },
  exView(el) { go({ v: 'ex', id: el.dataset.id }); },
  editSess(el) {
    if (S.active && S.active !== el.dataset.id) { alert('Finish your current workout first.'); return; }
    S.active = el.dataset.id; ui.open = null; ui.w = {};
    ui.tab = 'train'; ui.stack = [];
    save(); render(); window.scrollTo(0, 0);
  },
  delSess(el) {
    if (!confirm('Delete this workout? This cannot be undone.')) return;
    S.sessions = S.sessions.filter(s => s.id !== el.dataset.id);
    if (S.active === el.dataset.id) S.active = null;
    save(); ui.stack.pop(); render();
  },

  logBw() {
    const v = num($('#bw').value);
    if (v == null || v <= 0) { $('#bw').focus(); return; }
    const d = today();
    S.body = S.body.filter(b => b.date !== d);
    S.body.push({ date: d, kg: Math.round(v * 10) / 10 });
    save(); render(); toast('Weight logged');
  },
  delBw(el) {
    if (!confirm('Delete this entry?')) return;
    S.body = S.body.filter(b => b.date !== el.dataset.d);
    save(); render();
  },

  wkView(el) { go({ v: 'wk', id: el.dataset.id }); },
  newWk() {
    const w = { id: uid(), name: 'New workout', exercises: [] };
    S.workouts.push(w); save();
    go({ v: 'wk', id: w.id });
  },
  wkMove(el) {
    const w = wkOf(ui.stack[ui.stack.length - 1].id), i = Number(el.dataset.i), j = i + Number(el.dataset.d);
    if (j < 0 || j >= w.exercises.length) return;
    [w.exercises[i], w.exercises[j]] = [w.exercises[j], w.exercises[i]];
    save(); render();
  },
  wkRemove(el) {
    const w = wkOf(ui.stack[ui.stack.length - 1].id);
    w.exercises.splice(Number(el.dataset.i), 1);
    save(); render();
  },
  delWk() {
    const w = wkOf(ui.stack[ui.stack.length - 1].id);
    if (!confirm(`Delete “${w.name}”? Your logged workouts and exercise history stay.`)) return;
    S.workouts = S.workouts.filter(x => x !== w);
    save(); ui.stack.pop(); render();
  },
  exList() { go({ v: 'exList' }); },
  exEdit(el) { ui.sheet = { t: 'exEdit', id: el.dataset.id }; render(); },
  exStep(el) { exOf(ui.sheet.id).step = Number(el.dataset.v); save(); render(); },
  delEx() {
    const e = exOf(ui.sheet.id);
    if (!confirm(`Delete “${e.name}” and all of its logged sets? This cannot be undone.`)) return;
    S.exercises = S.exercises.filter(x => x !== e);
    S.workouts.forEach(w => (w.exercises = w.exercises.filter(id => id !== e.id)));
    S.sessions.forEach(s => { s.sets = s.sets.filter(x => x.ex !== e.id); s.extra = (s.extra || []).filter(id => id !== e.id); });
    S.sessions = S.sessions.filter(s => s.sets.length || s.id === S.active);
    ui.sheet = null; save();
    if (ui.stack.length && ui.stack[ui.stack.length - 1].v === 'ex') ui.stack.pop();
    render();
  },
  setRest(el) { S.settings.rest = Number(el.dataset.r); save(); render(); },
  tAdj(el) {
    if (!S.timer) return;
    const d = Number(el.dataset.d) * 1000;
    const now = Date.now();
    S.timer.end = Math.max(now, S.timer.end) + d;
    S.timer.dur = Math.max(1, S.timer.dur + Number(el.dataset.d));
    S.timer.done = S.timer.end <= now;
    save(); tickTimer();
  },
  tStop() { S.timer = null; save(); tickTimer(); },
  export: exportData,
};

function addExTo(id) {
  const sh = ui.sheet;
  if (sh.ctx === 'session') {
    const s = activeSession();
    s.extra = s.extra || [];
    if (!s.extra.includes(id)) s.extra.push(id);
    const w = wkOf(s.workout);
    if (sh.keep && w && !w.exercises.includes(id)) w.exercises.push(id);
    ui.open = id;
  } else if (sh.ctx === 'workout') {
    const w = wkOf(sh.wid);
    if (!w.exercises.includes(id)) w.exercises.push(id);
  }
  ui.sheet = null;
  save(); render();
  if (sh.ctx === 'session') {
    const c = document.querySelector(`.ex[data-ex="${id}"]`);
    if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

/* ---------- inputs ---------- */
const IN = {
  weight(el) { ui.w[wKey(activeSession(), el.dataset.id)] = el.value; },
  setWeight(el) {
    const v = num(el.value);
    if (v == null) return;
    sessOf(ui.sheet.sid).sets[ui.sheet.i].w = v;
    save();
  },
  q(el) { ui.sheet.q = el.value; $('#sheet .sheet-list').innerHTML = addExList(ui.sheet); },
};
const CH = {
  sessDate(el) { if (el.value) { activeSession().date = el.value; save(); render(); } },
  wkName(el) { const w = wkOf(ui.stack[ui.stack.length - 1].id); w.name = el.value.trim() || w.name; save(); render(); },
  exName(el) { const e = exOf(ui.sheet.id); e.name = el.value.trim() || e.name; save(); render(); },
  exNote(el) { exOf(ui.sheet.id).note = el.value.trim(); save(); render(); },
  import(el) {
    const f = el.files[0];
    if (!f) return;
    f.text().then(txt => {
      const d = JSON.parse(txt);
      if (!d || !d.v || !Array.isArray(d.sessions) || !Array.isArray(d.exercises)) throw new Error('Not a Lift Log backup');
      if (!confirm(`Restore backup with ${d.sessions.length} workouts? This replaces everything on this phone.`)) return;
      S = d; ui.stack = []; ui.open = null; ui.w = {};
      save(); render(); toast('Backup restored');
    }).catch(e => alert('Could not restore: ' + e.message));
    el.value = '';
  },
};

async function exportData() {
  const name = `liftlog-${today()}.json`;
  const file = new File([JSON.stringify(S)], name, { type: 'application/json' });
  const done = () => { S.lastExport = today(); save(); render(); };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); done(); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  done();
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const f = A[el.dataset.a];
  if (f) { e.preventDefault(); f(el, e); }
});
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.in; if (k && IN[k]) IN[k](e.target); });
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.ch; if (k && CH[k]) CH[k](e.target); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const k = e.target.dataset && e.target.dataset.enter;
  if (k && A[k]) { e.preventDefault(); A[k](e.target); }
  else if (e.target.tagName === 'INPUT') e.target.blur();
});
['touchend', 'click'].forEach(ev => document.addEventListener(ev, unlockAudio, { passive: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

render();
