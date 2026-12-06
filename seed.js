// One-time import of the old phone notes. Only used when the app has no saved data yet.
//
// Each (…) is one session. Numbers outside brackets are the weight, which carries forward.
// Unfinished brackets like (13,12, just mean fewer sets. "x" or an empty slot like (,,10)
// means the set was done but not logged.
//
// Dates are estimated at 4 workouts a week: the newest (…) of every exercise lands in the
// week of Mon 30 Nov 2026, and each older one a week earlier, on that workout's usual day.

const SEED_ANCHOR = '2026-11-30'; // a Monday

const SEED_WORKOUTS = [
  { id: 'chest', name: 'Chest & Triceps', day: 0 },          // Monday
  { id: 'back',  name: 'Back, Biceps & Shoulders', day: 1 }, // Tuesday
  { id: 'legs',  name: 'Legs', day: 3 },                     // Thursday
  { id: 'arms',  name: 'Arms', day: 5 },                     // Saturday
];

const SEED_NOTES = [
  ['chest', 'Smith machine', '60 (12,11,10) (14,12,10) 70 (8,8) (8,7,6) (9,9,8) (8,8,6) (11,10,7)'],
  ['chest', 'Chest press', '55 (10,) (10,9,9) (11,10,8) (13,12, (12,'],
  ['chest', 'Incline chest press', '15 (12,) (11,10,9) (13,11,'],
  ['chest', 'Triceps', '10 (9,7,6) (9,8,6) (11,9,7) (12,11, (12,6,6 (13, (10,7,8) (11,9,9) (14, 12.5 (9,7 (9,7,5) (9,8,6) (9,7)'],
  ['chest', 'Low cable chest', '12.5 (13,12,10) 13.5 (10,,10,8) (11,8 (12,11,10) (13,10, (13,10,8) 15 (10,8, (11,10) (13, (11,8)'],
  ['chest', 'Low back', '0 (12,11,10) (13,12,9) 5 (10, 10 (10,9 (10,10,10) 15 (11,11,10) 20 (10,10,8) (11,10 (12,11 (13, (15,13, 40 (10,10 (11,11,)'],
  ['chest', 'Forearms', '40 (13,11, (17,14,8) 45 (15,12,8) 50 (13,12,9) (13,10, (14,11,'],

  ['back', 'Lat', '75 (12,11, (13,10,9) (15,12, 80 (10,8,6) (11,8, (12,8) (12,10,7) (14,10) 85 (10,7, (11,9, (12, (13,11,8) (10,8'],
  ['back', 'Biceps', '17.5 (12,10,7) (12,11,10) 20 (11,8,8) (12,8,6) (12,8, (13,12 (14,11 22.5 (10, (7,8) (12,9)'],
  ['back', 'Hammer', '14 (16,14) (20,18) (18,16) 16 (16,14)'],
  ['back', 'Reverse biceps', '25 (10,8, 22.5 (14,12,10) 25 (10,9,8) (12,12,10) (13,12,10) (10,8, (12,10, (13,10, (14,12 (13,13) (15,13)'],
  ['back', 'Shoulders', '7.5 (14,13,12) 10 (12,10,10) (14,12, (14,13,10) (15,13, 12.5 (9,8, (10,8,7) (11,10 (12,11,9) (13,11 (11,8 (13, (12,10,10) (9,9,8) (12'],
  ['back', 'Row', '50 (11,9 (12,11, (15,12 55 (14,12, 60 (11,8,7) (12,10) (15,13) 64 (12,10,9) 68 (9, (11,'],

  ['legs', 'Pendulum', '30 (10,9,8) (12,10,9) (13,11,8) 35 (11,8,8) (11,9,8) (12,10,9) (10,9,9) (13,10,10) 40 (10,8, (8,6,5) (9,8,7) (10,8,7)'],
  ['legs', 'Calves', '99 (14,12, 108 (12,10,10) (12,10,9) (13,11,10) (14,12,9) 116 (12,9,8) (11,10,7) (14,10) (12,10,9) (14,13, 126 (12,9,8)'],
  ['legs', 'Quad', '105 (13,10,9) (15,12,12) 109 (12,11,10) (13,12,11) (12,11, 109 (x,11,10) (14,12,11)'],
  ['legs', 'Single leg', '41 (14,12,11) 46 (15,12) 50 (14,9,8) 55 (13,10,9) 59 (11,8,7)'],
  ['legs', 'Ham', '77 (14,14,12) 82 (14,14, 86 (12,12,10) 91 (13,12, (15,13,12) 96 (15,14,10) 109 (10,8,7) (12,10,6) (13,8,8)'],
  ['legs', 'Single leg ham', '50 (15, 64 (9,7'],
  ['legs', 'Abductor', '65 (12,12,10) 70 (13,11, (13,11, 70 (15,14) 75 (13,10 80 (10,8,6) (12,11) (12,9) (12,10) 85 (11, (13,7)'],

  ['arms', 'Biceps', '17.5 (15,13,12) 20 (14,10,7)'],
  ['arms', 'Triceps', '10 (10,9) (14,11,10)'],
  ['arms', 'Shoulders', '10 (15,12,12) 12.5 (7,7,7)'],
  ['arms', 'Reverse biceps', '22.5 (15, 25 (14,12,11)'],
  ['arms', 'Chest press triceps', '77 (,,10)'],
];

const SEED_EXERCISE_NOTES = { Calves: 'Half-way range of motion' };

// Turns "20 (11,8,8) (12, 22.5 (10," into [{w:20, reps:[11,8,8]}, {w:20, reps:[12]}, {w:22.5, reps:[10]}]
function parseNotes(text) {
  const out = [];
  let w = null, slots = null, i = 0;
  const n = text.length;
  const close = () => {
    if (!slots) return;
    while (slots.length && slots[slots.length - 1] === '') slots.pop(); // unfinished = fewer sets
    if (slots.length) out.push({ w, reps: slots.map(s => (s === '' || s === 'x' ? null : Number(s))) });
    slots = null;
  };
  while (i < n) {
    const c = text[i];
    if (c === '(') { close(); slots = ['']; i++; }
    else if (c === ')') { close(); i++; }
    else if (c === ',') { if (slots) slots.push(''); i++; }
    else if (/[0-9x]/.test(c)) {
      let j = i + 1;
      if (c !== 'x') while (j < n && /[0-9.]/.test(text[j])) j++;
      const tok = text.slice(i, j).replace(/\.$/, '');
      let k = j;
      while (k < n && text[k] === ' ') k++;
      // Inside an unclosed bracket, "(14, 12.5 (9" starts a new weight but "(12,6,6 (13" does not:
      // a weight has a space before it and a "(" after it.
      const spaced = i > 0 && text[i - 1] === ' ';
      if (tok !== 'x' && (!slots || (spaced && text[k] === '('))) { close(); w = Number(tok); }
      else if (slots) {
        if (slots[slots.length - 1] !== '') slots.push(tok);
        else slots[slots.length - 1] = tok;
      }
      i = j;
    } else i++;
  }
  close();
  return out;
}

function buildSeed() {
  const S = { v: 1, exercises: [], workouts: [], sessions: [], body: [], settings: { rest: 120 }, active: null, timer: null, lastExport: null };
  const exByName = {};
  const sessByKey = {};
  const anchor = parseYmd(SEED_ANCHOR);
  for (const w of SEED_WORKOUTS) S.workouts.push({ id: w.id, name: w.name, exercises: [] });

  for (const [wid, name, text] of SEED_NOTES) {
    let ex = exByName[name];
    if (!ex) {
      ex = { id: uid(), name, step: 2.5, note: SEED_EXERCISE_NOTES[name] || '' };
      exByName[name] = ex;
      S.exercises.push(ex);
    }
    const wk = S.workouts.find(w => w.id === wid);
    if (!wk.exercises.includes(ex.id)) wk.exercises.push(ex.id);

    const groups = parseNotes(text);
    const day = SEED_WORKOUTS.find(w => w.id === wid).day;
    groups.forEach((g, k) => {
      const weeksBack = groups.length - 1 - k;
      const d = new Date(anchor);
      d.setDate(d.getDate() + day - 7 * weeksBack);
      const date = ymd(d);
      const key = wid + date;
      let s = sessByKey[key];
      if (!s) {
        s = { id: uid(), date, workout: wid, sets: [], extra: [], imported: true, created: 0 };
        sessByKey[key] = s;
        S.sessions.push(s);
      }
      for (const r of g.reps) s.sets.push({ ex: ex.id, w: g.w, r });
    });
  }

  // Guess each exercise's +/- step from the smallest jump between weights it has used.
  for (const ex of S.exercises) {
    const ws = [...new Set(S.sessions.flatMap(s => s.sets.filter(x => x.ex === ex.id).map(x => x.w)))].sort((a, b) => a - b);
    let step = Infinity;
    for (let i = 1; i < ws.length; i++) if (ws[i] - ws[i - 1] > 0) step = Math.min(step, ws[i] - ws[i - 1]);
    if (isFinite(step) && step <= 10) ex.step = Math.round(step * 100) / 100;
  }
  return S;
}
