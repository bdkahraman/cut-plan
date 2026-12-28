'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../gym-core.js');

const DAY = 864e5;
const T0 = new Date(2026, 11, 18, 18, 0, 0).getTime(); // Fri 18 Dec 2026, 18:00 local
const S = (kg, reps, type) => ({ type: type || 'normal', kg, reps, done: true });
const W = (id, start, exercises, extra) => Object.assign({
  id, title: 'Workout', routineId: null, start, end: start + 36e5, d: G.isoDate(start), notes: '',
  exercises: exercises.map(e => ({ name: e[0], notes: '', sets: e[1] }))
}, extra || {});
const clone = o => JSON.parse(JSON.stringify(o));
function fakeStorage(init) {
  const m = Object.assign({}, init || {});
  return {
    m,
    getItem: k => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: k => { delete m[k]; }
  };
}

/* ---------- constants ---------- */
test('library keeps the old names and adds the new ones', () => {
  const all = Object.keys(G.EXERCISES).reduce((a, k) => a.concat(G.EXERCISES[k]), []);
  assert.deepEqual(Object.keys(G.EXERCISES), ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core']);
  ['Bench press', 'Incline bench press', 'Incline dumbbell press', 'Dumbbell press', 'Chest fly', 'Dips',
    'Lat pulldown', 'Pull-up', 'Seated row', 'Barbell row', 'Dumbbell row', 'Deadlift',
    'Overhead press', 'Dumbbell shoulder press', 'Lateral raise', 'Rear delt fly', 'Face pull',
    'Barbell curl', 'Dumbbell curl', 'Hammer curl', 'Triceps pushdown', 'Skull crusher', 'Overhead triceps extension',
    'Squat', 'Leg press', 'Romanian deadlift', 'Leg extension', 'Leg curl', 'Hip thrust', 'Calf raise',
    'Cable crunch', 'Hanging leg raise', 'Ab machine',
    'Seated cable row', 'Chest supported row', 'Cable rear delt fly', 'Seated bicep curl', 'Triceps rope pushdown', 'Abs and core'
  ].forEach(n => assert.ok(all.includes(n), n));
  assert.equal(new Set(all).size, all.length, 'no duplicates');
  assert.deepEqual(G.SET_TYPES, ['normal', 'warmup', 'failure', 'drop']);
  assert.deepEqual(G.TYPE_LABEL, { normal: '', warmup: 'W', failure: 'F', drop: 'D' });
});

test('defaultRoutines are Pull and Push with 2 sets each, all names in the library', () => {
  const r = G.defaultRoutines();
  const all = Object.keys(G.EXERCISES).reduce((a, k) => a.concat(G.EXERCISES[k]), []);
  assert.deepEqual(r.map(x => x.title), ['Pull', 'Push']);
  assert.deepEqual(r[0].exercises.map(e => e.name), ['Lat pulldown', 'Seated cable row', 'Chest supported row', 'Cable rear delt fly', 'Seated bicep curl', 'Hammer curl', 'Abs and core']);
  assert.deepEqual(r[1].exercises.map(e => e.name), ['Bench press', 'Incline dumbbell press', 'Chest fly', 'Lateral raise', 'Dumbbell shoulder press', 'Dips', 'Triceps rope pushdown', 'Abs and core']);
  r.forEach(x => { assert.ok(x.id); x.exercises.forEach(e => { assert.equal(e.sets, 2); assert.ok(all.includes(e.name), e.name); }); });
  assert.notEqual(r[0].id, r[1].id);
});

/* ---------- small helpers ---------- */
test('isoDate is the local date', () => {
  assert.equal(G.isoDate(new Date(2026, 11, 5, 23, 59)), '2026-12-05');
  assert.equal(G.isoDate(new Date(2027, 0, 1, 0, 1).getTime()), '2027-01-01');
});

test('e1rm is Epley, one rep is the weight itself', () => {
  assert.equal(G.e1rm(60, 1), 60);
  assert.ok(Math.abs(G.e1rm(60, 8) - 76) < 1e-9);
  assert.ok(Math.abs(G.e1rm(100, 30) - 200) < 1e-9);
});

test('fmtKg and fmtDuration', () => {
  assert.equal(G.fmtKg(60), '60');
  assert.equal(G.fmtKg(62.5), '62.5');
  assert.equal(G.fmtKg(7.25), '7.25');
  assert.equal(G.fmtKg(0), '0');
  assert.equal(G.fmtDuration(45 * 6e4), '45m');
  assert.equal(G.fmtDuration(65 * 6e4), '1h 05m');
  assert.equal(G.fmtDuration(120 * 6e4), '2h 00m');
  assert.equal(G.fmtDuration(20000), '0m');
});

/* ---------- migration ---------- */
test('migrateLegacy: one workout per date, exercises in first-seen order, sets in logged order', () => {
  const t = new Date(2026, 11, 21, 12, 0).getTime();
  const legacy = [
    { id: 'c', d: '2026-12-21', ex: 'Bench press', kg: 60, reps: 7, t: t + 3000 },
    { id: 'a', d: '2026-12-21', ex: 'Bench press', kg: 57.5, reps: 8, t: t + 1000 },
    { id: 'b', d: '2026-12-21', ex: 'Dips', kg: 0, reps: 12, t: t + 2000 },
    { id: 'z', d: '2026-12-18', ex: 'Squat', kg: 80, reps: 5 },
    { id: 'bad', d: 'nope', ex: 'Squat', kg: 80, reps: 5, t: 1 },
    { id: 'bad2', d: '2026-12-18', ex: 'Squat', kg: 80, reps: 0, t: 1 }
  ];
  const before = clone(legacy);
  const out = G.migrateLegacy(legacy);
  assert.deepEqual(legacy, before, 'input untouched');
  assert.equal(out.length, 2);
  assert.deepEqual(out.map(w => w.d), ['2026-12-18', '2026-12-21']);
  const a = out[0], b = out[1];
  assert.equal(a.title, 'Workout'); assert.equal(a.routineId, null); assert.equal(a.notes, '');
  assert.equal(a.start, new Date(2026, 11, 18, 12, 0).getTime(), 'local noon when no t');
  assert.equal(a.end, a.start);
  assert.equal(b.start, t + 1000); assert.equal(b.end, t + 3000);
  assert.deepEqual(b.exercises.map(e => e.name), ['Bench press', 'Dips']);
  assert.deepEqual(b.exercises[0].sets, [S(57.5, 8), S(60, 7)]);
  assert.deepEqual(b.exercises[1].sets, [S(0, 12)]);
  assert.notEqual(a.id, b.id);
  assert.deepEqual(G.migrateLegacy(null), []);
  assert.deepEqual(G.migrateLegacy([]), []);
});

/* ---------- previous + start ---------- */
const HIST = [
  W('w1', T0, [['Bench press', [S(55, 8), S(55, 8)]]]),
  W('w3', T0 + 5 * DAY, [['Bench press', [S(60, 8)]]]),
  W('w2', T0 + 3 * DAY, [['Bench press', [S(40, 10, 'warmup'), S(57.5, 8), S(57.5, 7)]], ['Dips', [S(0, 12)]]])
];

test('previousFor picks the latest workout that started before the given time', () => {
  assert.equal(G.previousFor(HIST, 'Bench press', T0 + 6 * DAY).start, T0 + 5 * DAY);
  const p = G.previousFor(HIST, 'Bench press', T0 + 5 * DAY);
  assert.equal(p.start, T0 + 3 * DAY);
  assert.equal(p.d, G.isoDate(T0 + 3 * DAY));
  assert.equal(p.sets.length, 3);
  assert.equal(G.previousFor(HIST, 'Bench press', T0), null);
  assert.equal(G.previousFor(HIST, 'Squat', T0 + 9 * DAY), null);
  assert.equal(G.previousFor(HIST, 'Dips', T0 + 9 * DAY).start, T0 + 3 * DAY);
  assert.equal(G.previousFor([], 'Dips', 1), null);
});

test('startWorkout prefills rows by index, beyond-last and no-history', () => {
  const now = T0 + 4 * DAY;
  const routine = { id: 'r1', title: 'Push', exercises: [{ name: 'Bench press', sets: 4 }, { name: 'Squat', sets: 2 }, { name: 'Dips', sets: 0 }] };
  const a = G.startWorkout({ routine, workouts: HIST, now });
  assert.equal(a.title, 'Push'); assert.equal(a.routineId, 'r1');
  assert.equal(a.start, now); assert.equal(a.end, null); assert.equal(a.d, G.isoDate(now)); assert.equal(a.notes, '');
  assert.ok(a.id);
  const bench = a.exercises[0];
  assert.deepEqual(bench.sets, [
    { type: 'warmup', kg: 40, reps: 10, done: false },
    { type: 'normal', kg: 57.5, reps: 8, done: false },
    { type: 'normal', kg: 57.5, reps: 7, done: false },
    { type: 'normal', kg: 57.5, reps: 7, done: false }
  ]);
  assert.deepEqual(a.exercises[1].sets, [{ type: 'normal', kg: null, reps: null, done: false }, { type: 'normal', kg: null, reps: null, done: false }]);
  assert.equal(a.exercises[2].sets.length, 1, 'at least one row');
  assert.deepEqual(a.exercises[2].sets[0], { type: 'normal', kg: 0, reps: 12, done: false });
  assert.equal(a.exercises[0].notes, '');

  const e = G.startWorkout({ routine: null, workouts: HIST, now });
  assert.equal(e.title, 'Workout'); assert.equal(e.routineId, null); assert.deepEqual(e.exercises, []);
});

test('failure and drop types are not carried into the prefill', () => {
  const h = [W('x', T0, [['Squat', [S(80, 5, 'failure'), S(60, 10, 'drop')]]])];
  const a = G.startWorkout({ routine: { id: 'r', title: 'Legs', exercises: [{ name: 'Squat', sets: 2 }] }, workouts: h, now: T0 + DAY });
  assert.deepEqual(a.exercises[0].sets.map(s => s.type), ['normal', 'normal']);
  assert.deepEqual(a.exercises[0].sets.map(s => s.kg), [80, 60]);
});

/* ---------- editing the active workout ---------- */
function active() {
  return G.startWorkout({ routine: { id: 'r1', title: 'Push', exercises: [{ name: 'Bench press', sets: 2 }, { name: 'Dips', sets: 2 }] }, workouts: HIST, now: T0 + 6 * DAY });
}

test('addExercise appends two prefilled rows and does not mutate', () => {
  const a = active(), before = clone(a);
  const b = G.addExercise(a, 'Squat', HIST);
  assert.deepEqual(a, before);
  assert.equal(b.exercises.length, 3);
  assert.deepEqual(b.exercises[2], { name: 'Squat', notes: '', sets: [{ type: 'normal', kg: null, reps: null, done: false }, { type: 'normal', kg: null, reps: null, done: false }] });
  const c = G.addExercise(a, 'Bench press', HIST);
  assert.deepEqual(c.exercises[2].sets, [{ type: 'normal', kg: 60, reps: 8, done: false }, { type: 'normal', kg: 60, reps: 8, done: false }]);
});

test('removeExercise and moveExercise', () => {
  const a = active();
  assert.deepEqual(G.removeExercise(a, 0).exercises.map(e => e.name), ['Dips']);
  assert.deepEqual(G.moveExercise(a, 0, 1).exercises.map(e => e.name), ['Dips', 'Bench press']);
  assert.deepEqual(G.moveExercise(a, 1, -1).exercises.map(e => e.name), ['Dips', 'Bench press']);
  assert.deepEqual(G.moveExercise(a, 0, -1).exercises.map(e => e.name), ['Bench press', 'Dips'], 'edge is a no-op');
  assert.deepEqual(G.moveExercise(a, 1, 1).exercises.map(e => e.name), ['Bench press', 'Dips']);
  assert.deepEqual(G.removeExercise(a, 9).exercises.length, 2);
  assert.equal(a.exercises.length, 2);
});

test('addSet copies kg and reps of the last row, normal and not done', () => {
  let a = active();
  a = G.updateSet(a, 0, 1, { kg: 62.5, reps: 6, type: 'failure' });
  a = G.toggleDone(a, 0, 1, HIST).active;
  const before = clone(a);
  const b = G.addSet(a, 0);
  assert.deepEqual(a, before, 'input untouched');
  assert.equal(b.exercises[0].sets.length, 3);
  assert.deepEqual(b.exercises[0].sets[2], { type: 'normal', kg: 62.5, reps: 6, done: false });
  const empty = G.addExercise(G.startWorkout({ routine: null, workouts: [], now: 1 }), 'Squat', []);
  const noRows = G.removeSet(G.removeSet(empty, 0, 0), 0, 0);
  assert.equal(noRows.exercises[0].sets.length, 0);
  assert.deepEqual(G.addSet(noRows, 0).exercises[0].sets, [{ type: 'normal', kg: null, reps: null, done: false }]);
});

test('removeSet and updateSet', () => {
  const a = active(), before = clone(a);
  const b = G.removeSet(a, 0, 0);
  assert.equal(b.exercises[0].sets.length, 1);
  const c = G.updateSet(a, 1, 0, { kg: 5, type: 'warmup' });
  assert.deepEqual(c.exercises[1].sets[0], { type: 'warmup', kg: 5, reps: 12, done: false });
  const d = G.updateSet(a, 1, 0, { reps: null, type: 'bogus' });
  assert.equal(d.exercises[1].sets[0].reps, null);
  assert.equal(d.exercises[1].sets[0].type, 'normal', 'unknown type ignored');
  assert.deepEqual(G.updateSet(a, 5, 5, { kg: 1 }), a, 'out of range is a no-op');
  assert.deepEqual(a, before);
});

test('canComplete edge cases', () => {
  assert.equal(G.canComplete({ kg: 60, reps: 8 }), true);
  assert.equal(G.canComplete({ kg: 0, reps: 12 }), true, '0 kg is bodyweight');
  assert.equal(G.canComplete({ kg: 2.5, reps: 1 }), true);
  assert.equal(G.canComplete({ kg: null, reps: 8 }), false);
  assert.equal(G.canComplete({ kg: 60, reps: null }), false);
  assert.equal(G.canComplete({ kg: 60, reps: 0 }), false);
  assert.equal(G.canComplete({ kg: 60, reps: 7.5 }), false);
  assert.equal(G.canComplete({ kg: -5, reps: 8 }), false);
  assert.equal(G.canComplete({ kg: NaN, reps: 8 }), false);
  assert.equal(G.canComplete({ kg: '60', reps: '8' }), false);
  assert.equal(G.canComplete(null), false);
});

test('toggleDone ticks, unticks and refuses incomplete rows', () => {
  let a = G.addExercise(G.startWorkout({ routine: null, workouts: [], now: 1 }), 'Squat', []);
  const before = clone(a);
  let r = G.toggleDone(a, 0, 0, []);
  assert.equal(r.active.exercises[0].sets[0].done, false, 'empty row cannot complete');
  assert.deepEqual(r.records, []);
  a = G.updateSet(a, 0, 0, { kg: 80, reps: 5 });
  r = G.toggleDone(a, 0, 0, []);
  assert.equal(r.active.exercises[0].sets[0].done, true);
  assert.deepEqual(r.records, [], 'first ever log has no records');
  assert.equal(a.exercises[0].sets[0].done, false, 'input untouched');
  r = G.toggleDone(r.active, 0, 0, []);
  assert.equal(r.active.exercises[0].sets[0].done, false);
  assert.deepEqual(r.records, []);
  assert.deepEqual(G.toggleDone(before, 3, 3, []).active, before);
});

/* ---------- records ---------- */
const types = recs => recs.map(r => r.type);

test('records: weight, e1rm and set volume, each strictly higher', () => {
  let a = active(); // history best bench: 60 x 8 (e1rm 76, volume 480)
  a = G.updateSet(a, 0, 0, { kg: 62.5, reps: 8 });
  let r = G.toggleDone(a, 0, 0, HIST);
  assert.deepEqual(types(r.records), ['weight', 'e1rm', 'setVolume']);
  assert.deepEqual(r.records.map(x => x.label), ['Heaviest weight', 'Best estimated max', 'Best set volume']);
  assert.equal(r.records[0].value, 62.5);
  assert.ok(Math.abs(r.records[1].value - G.e1rm(62.5, 8)) < 1e-9);
  assert.equal(r.records[2].value, 500);

  a = G.updateSet(active(), 0, 0, { kg: 60, reps: 8 });
  assert.deepEqual(G.toggleDone(a, 0, 0, HIST).records, [], 'equal is not a record');

  a = G.updateSet(active(), 0, 0, { kg: 60, reps: 9 });
  assert.deepEqual(types(G.toggleDone(a, 0, 0, HIST).records), ['e1rm', 'setVolume']);

  a = G.updateSet(active(), 0, 0, { kg: 65, reps: 2 });
  assert.deepEqual(types(G.toggleDone(a, 0, 0, HIST).records), ['weight']);

  a = G.updateSet(active(), 0, 0, { kg: 30, reps: 20 });
  assert.deepEqual(types(G.toggleDone(a, 0, 0, HIST).records), ['setVolume']);
});

test('records: measured against earlier done sets in the same active workout', () => {
  let a = active();
  a = G.updateSet(a, 0, 0, { kg: 65, reps: 8 });
  a = G.toggleDone(a, 0, 0, HIST).active;
  a = G.updateSet(a, 0, 1, { kg: 62.5, reps: 8 });
  const r = G.toggleDone(a, 0, 1, HIST);
  assert.equal(r.active.exercises[0].sets[1].done, true);
  assert.deepEqual(r.records, [], 'beats history but not the set already done today');
  assert.deepEqual(types(G.recordsForSet(HIST, r.active, 0, 0)), ['weight', 'e1rm', 'setVolume']);
});

test('records: undone sets in the active workout do not count', () => {
  let a = active();
  a = G.updateSet(a, 0, 0, { kg: 100, reps: 8 }); // typed, not ticked
  a = G.updateSet(a, 0, 1, { kg: 62.5, reps: 8 });
  assert.deepEqual(types(G.toggleDone(a, 0, 1, HIST).records), ['weight', 'e1rm', 'setVolume']);
});

test('records: none the first time an exercise is ever logged', () => {
  let a = G.addExercise(active(), 'Squat', HIST);
  a = G.updateSet(a, 2, 0, { kg: 100, reps: 5 });
  a = G.toggleDone(a, 2, 0, HIST).active;
  a = G.updateSet(a, 2, 1, { kg: 110, reps: 5 });
  const r = G.toggleDone(a, 2, 1, HIST);
  assert.deepEqual(r.records, []);
  assert.deepEqual(G.recordsForSet(HIST, r.active, 2, 0), []);
});

test('records: warm-ups never earn and never count', () => {
  let a = G.updateSet(active(), 0, 0, { kg: 200, reps: 8, type: 'warmup' });
  let r = G.toggleDone(a, 0, 0, HIST);
  assert.deepEqual(r.records, [], 'a warm-up earns nothing');
  a = G.updateSet(r.active, 0, 1, { kg: 62.5, reps: 8 });
  assert.deepEqual(types(G.toggleDone(a, 0, 1, HIST).records), ['weight', 'e1rm', 'setVolume'], 'the done warm-up is ignored');

  const h = [W('h', T0, [['Squat', [S(150, 5, 'warmup'), S(100, 5)]]])];
  let b = G.startWorkout({ routine: { id: 'r', title: 'Legs', exercises: [{ name: 'Squat', sets: 1 }] }, workouts: h, now: T0 + DAY });
  b = G.updateSet(b, 0, 0, { kg: 105, reps: 5, type: 'normal' });
  assert.deepEqual(types(G.toggleDone(b, 0, 0, h).records), ['weight', 'e1rm', 'setVolume'], 'history warm-up ignored');

  const onlyWarm = [W('h', T0, [['Squat', [S(150, 5, 'warmup')]]])];
  let c = G.startWorkout({ routine: null, workouts: onlyWarm, now: T0 + DAY });
  c = G.updateSet(G.addExercise(c, 'Squat', onlyWarm), 0, 0, { kg: 160, reps: 5, type: 'normal' });
  assert.deepEqual(G.toggleDone(c, 0, 0, onlyWarm).records, [], 'only warm-ups before counts as never logged');
});

test('records: bodyweight sets only earn most reps', () => {
  let a = active(); // history dips: 0 kg x 12
  a = G.updateSet(a, 1, 0, { kg: 0, reps: 13 });
  const r = G.toggleDone(a, 1, 0, HIST);
  assert.deepEqual(r.records, [{ type: 'reps', value: 13, label: 'Most reps' }]);
  a = G.updateSet(active(), 1, 0, { kg: 0, reps: 12 });
  assert.deepEqual(G.toggleDone(a, 1, 0, HIST).records, []);
  a = G.updateSet(r.active, 1, 1, { kg: 0, reps: 13 });
  assert.deepEqual(G.toggleDone(a, 1, 1, HIST).records, [], 'equal to the set done a moment ago');
});

test('recordsForSet is empty for rows that cannot complete or do not exist', () => {
  const a = G.updateSet(active(), 0, 0, { kg: null, reps: 8 });
  assert.deepEqual(G.recordsForSet(HIST, a, 0, 0), []);
  assert.deepEqual(G.recordsForSet(HIST, a, 7, 0), []);
});

/* ---------- finishing ---------- */
test('finishWorkout: null when nothing is done', () => {
  assert.equal(G.finishWorkout(active(), T0 + 7 * DAY, HIST), null);
  assert.equal(G.finishWorkout(null, 1, HIST), null);
});

test('finishWorkout drops undone sets and empty exercises, and sums up', () => {
  let a = G.addExercise(active(), 'Squat', HIST);
  a = G.updateSet(a, 0, 0, { kg: 40, reps: 10, type: 'warmup' });
  a = G.toggleDone(a, 0, 0, HIST).active;
  a = G.updateSet(a, 0, 1, { kg: 62.5, reps: 8 });
  a = G.toggleDone(a, 0, 1, HIST).active;
  a = G.addSet(a, 0);
  a = G.updateSet(a, 0, 2, { kg: 65, reps: 6 });
  a = G.toggleDone(a, 0, 2, HIST).active;
  a = G.addSet(a, 0); // left undone
  a = G.updateSet(a, 2, 0, { kg: 100, reps: 5 });
  a = G.toggleDone(a, 2, 0, HIST).active; // squat: first time, no records
  const before = clone(a);
  const now = a.start + 50 * 6e4;
  const out = G.finishWorkout(a, now, HIST);
  assert.deepEqual(a, before, 'input untouched');
  const w = out.workout;
  assert.equal(w.end, now); assert.equal(w.id, a.id); assert.equal(w.title, 'Push'); assert.equal(w.d, a.d);
  assert.deepEqual(w.exercises.map(e => e.name), ['Bench press', 'Squat'], 'dips had no done sets');
  assert.deepEqual(w.exercises[0].sets, [S(40, 10, 'warmup'), S(62.5, 8), S(65, 6)]);
  assert.deepEqual(w.exercises[1].sets, [S(100, 5)]);
  const s = out.summary;
  assert.equal(s.durationMs, 50 * 6e4);
  assert.equal(s.sets, 4);
  assert.equal(s.exercises, 2);
  assert.equal(s.volume, 62.5 * 8 + 65 * 6 + 100 * 5, 'warm-up left out of volume');
  assert.equal(G.workoutVolume(w), s.volume);
  const bench = s.records.filter(r => r.name === 'Bench press');
  assert.deepEqual(types(bench).sort(), ['e1rm', 'setVolume', 'weight']);
  assert.equal(bench.find(r => r.type === 'weight').value, 65, 'best of the session per type');
  assert.equal(bench.find(r => r.type === 'setVolume').value, 500);
  assert.ok(Math.abs(bench.find(r => r.type === 'e1rm').value - G.e1rm(62.5, 8)) < 1e-9);
  assert.ok(bench.every(r => typeof r.label === 'string' && r.label));
  assert.equal(s.records.filter(r => r.name === 'Squat').length, 0);
});

/* ---------- routines ---------- */
test('routineChanged and routineFromWorkout', () => {
  const routine = { id: 'r1', title: 'Push', exercises: [{ name: 'Bench press', sets: 2 }, { name: 'Dips', sets: 2 }] };
  const same = W('a', T0, [['Bench press', [S(60, 8), S(60, 8)]], ['Dips', [S(0, 10), S(0, 10)]]]);
  assert.equal(G.routineChanged(routine, same), false);
  assert.equal(G.routineChanged(routine, W('b', T0, [['Bench press', [S(60, 8), S(60, 8), S(60, 6)]], ['Dips', [S(0, 10), S(0, 10)]]])), true, 'set count');
  assert.equal(G.routineChanged(routine, W('c', T0, [['Dips', [S(0, 10), S(0, 10)]], ['Bench press', [S(60, 8), S(60, 8)]]])), true, 'order');
  assert.equal(G.routineChanged(routine, W('d', T0, [['Bench press', [S(60, 8), S(60, 8)]]])), true, 'missing exercise');
  assert.equal(G.routineChanged(routine, W('e', T0, [['Bench press', [S(70, 3), S(50, 20)]], ['Dips', [S(5, 10), S(0, 1)]]])), false, 'weights and reps do not count');
  const r = G.routineFromWorkout(W('f', T0, [['Squat', [S(80, 5), S(80, 5), S(80, 5)]], ['Leg curl', [S(30, 12)]]], { title: 'Legs' }), 'r9', 'Leg day');
  assert.deepEqual(r, { id: 'r9', title: 'Leg day', exercises: [{ name: 'Squat', sets: 3 }, { name: 'Leg curl', sets: 1 }] });
  const r2 = G.routineFromWorkout(W('g', T0, [['Squat', [S(80, 5)]]], { title: 'Legs' }));
  assert.equal(r2.title, 'Legs'); assert.ok(r2.id);
});

/* ---------- stats ---------- */
test('exerciseStats: sessions ascending with bests', () => {
  const st = G.exerciseStats(HIST, 'Bench press');
  assert.deepEqual(st.sessions.map(s => s.start), [T0, T0 + 3 * DAY, T0 + 5 * DAY]);
  const s2 = st.sessions[1];
  assert.equal(s2.d, G.isoDate(T0 + 3 * DAY));
  assert.equal(s2.sets.length, 3);
  assert.deepEqual(s2.top, { kg: 57.5, reps: 8 }, 'warm-up is not the top set');
  assert.ok(Math.abs(s2.e1rm - G.e1rm(57.5, 8)) < 1e-9);
  assert.equal(s2.bestSetVol, 460);
  assert.equal(s2.sessionVol, 57.5 * 8 + 57.5 * 7);
  assert.equal(s2.maxReps, 8);
  assert.deepEqual(st.sessions[0].records, [], 'no records in the first session');
  assert.deepEqual(types(st.sessions[1].records), ['weight', 'e1rm', 'setVolume']);
  assert.deepEqual(types(st.sessions[2].records), ['weight', 'e1rm', 'setVolume']);
  assert.deepEqual(st.best.weight, { kg: 60, reps: 8, d: G.isoDate(T0 + 5 * DAY) });
  assert.ok(Math.abs(st.best.e1rm.value - 76) < 1e-9); assert.equal(st.best.e1rm.d, G.isoDate(T0 + 5 * DAY));
  assert.deepEqual(st.best.setVol, { value: 480, d: G.isoDate(T0 + 5 * DAY) });
  assert.deepEqual(st.best.sessionVol, { value: 880, d: G.isoDate(T0) });
  assert.equal(G.exerciseStats(HIST, 'Squat'), null);
  assert.equal(G.exerciseStats([], 'Bench press'), null);
});

test('exercisesWithData and workoutsByDate', () => {
  const more = HIST.concat([W('w4', T0 + 6 * DAY, [['Squat', [S(80, 5)]]])]);
  assert.deepEqual(G.exercisesWithData(more), ['Squat', 'Bench press', 'Dips']);
  assert.deepEqual(G.exercisesWithData([]), []);
  const by = G.workoutsByDate(more.concat([W('w5', T0 + 6 * DAY + 36e5, [['Dips', [S(0, 9)]]])]));
  assert.equal(Object.keys(by).length, 4);
  assert.deepEqual(by[G.isoDate(T0 + 6 * DAY)].map(w => w.id), ['w4', 'w5']);
});

/* ---------- store ---------- */
test('store.load migrates once and seeds the default routines', () => {
  const t = new Date(2026, 11, 21, 12, 0).getTime();
  const st = fakeStorage({ 'cut.gym.sets': JSON.stringify([
    { id: 'a', d: '2026-12-21', ex: 'Bench press', kg: 57.5, reps: 8, t },
    { id: 'b', d: '2026-12-23', ex: 'Bench press', kg: 60, reps: 8, t: t + 2 * DAY }
  ]), 'cut.gym.custom': JSON.stringify(['Zercher squat']) });
  G.store.useStorage(st);
  const s = G.store.load();
  assert.equal(s.workouts.length, 2);
  assert.equal(s.active, null);
  assert.deepEqual(s.routines.map(r => r.title), ['Pull', 'Push']);
  assert.deepEqual(s.custom, ['Zercher squat']);
  assert.equal(st.m['cut.gym.migrated'], '1');
  assert.equal(JSON.parse(st.m['cut.gym.workouts']).length, 2);
  assert.equal(JSON.parse(st.m['cut.gym.routines']).length, 2);
  assert.ok(st.m['cut.gym.sets'], 'legacy sets are never deleted');
  const again = G.store.load();
  assert.equal(again.workouts.length, 2, 'migration does not run twice');
  delete st.m['cut.gym.migrated'];
  assert.equal(G.store.load().workouts.length, 2, 'a repeated migration does not duplicate days');
});

test('store: no legacy sets means no migration flag, saved routines are kept', () => {
  const st = fakeStorage({ 'cut.gym.routines': JSON.stringify([{ id: 'x', title: 'Legs', exercises: [{ name: 'Squat', sets: 3 }] }]) });
  G.store.useStorage(st);
  const s = G.store.load();
  assert.deepEqual(s.workouts, []);
  assert.deepEqual(s.routines.map(r => r.title), ['Legs']);
  assert.equal(st.m['cut.gym.migrated'], undefined);
  G.store.saveRoutines([]);
  assert.deepEqual(G.store.load().routines, [], 'an emptied list is not reseeded');
});

test('store: save and load round trip, saveActive(null) clears', () => {
  const st = fakeStorage();
  G.store.useStorage(st);
  const a = active();
  G.store.saveActive(a);
  G.store.saveWorkouts(HIST);
  G.store.saveCustom(['My lift']);
  st.setItem('cut.gym.v2', '1');                 /* already tidied: nothing is touched */
  let s = G.store.load();
  assert.deepEqual(s.active, a);
  assert.deepEqual(s.workouts, HIST);
  assert.deepEqual(s.custom, ['My lift']);
  G.store.saveActive(null);
  assert.equal(st.m['cut.gym.active'], undefined);
  assert.equal(G.store.load().active, null);
});

test('store never throws on broken storage or bad JSON', () => {
  G.store.useStorage({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } });
  assert.doesNotThrow(() => {
    const s = G.store.load();
    assert.deepEqual(s.workouts, []); assert.equal(s.active, null); assert.equal(s.routines.length, 2); assert.deepEqual(s.custom, []);
    G.store.saveWorkouts([]); G.store.saveActive(null); G.store.saveActive({}); G.store.saveRoutines([]); G.store.saveCustom([]);
  });
  const st = fakeStorage({ 'cut.gym.workouts': '{oops', 'cut.gym.active': '"text"', 'cut.gym.routines': '5', 'cut.gym.custom': '{}', 'cut.gym.sets': 'nope' });
  G.store.useStorage(st);
  const s = G.store.load();
  assert.deepEqual(s.workouts, []); assert.equal(s.active, null); assert.equal(s.routines.length, 2); assert.deepEqual(s.custom, []);
});


/* ---------- round 2: the day log ---------- */
const set = (kg, reps, done = true) => ({ type: 'normal', kg, reps, done });
function exportShape() {
  /* same shape as a real export: three timed workouts on one day (Push, Pull, Push), then two later days */
  return [
    { id: 'a', title: 'Push', routineId: 'routine-push', start: 1000, end: 2000, d: '2026-12-24', notes: '', exercises: [
      { name: 'Incline dumbbell press', notes: '', sets: [set(30, 8), set(30, 8)] }, { name: 'Chest fly', notes: '', sets: [set(86, 10), set(86, 10)] }] },
    { id: 'b', title: 'Pull', routineId: 'routine-pull', start: 3000, end: 4000, d: '2026-12-24', notes: '', exercises: [
      { name: 'Lat pulldown', notes: '', sets: [set(66, 10), set(73, 6)] }, { name: 'Seated cable row', notes: '', sets: [set(66, 8)] }] },
    { id: 'c', title: 'Push', routineId: 'routine-push', start: 5000, end: 6000, d: '2026-12-24', notes: '', exercises: [
      { name: 'Dips', notes: '', sets: [set(0, 8)] }, { name: 'Chest fly', notes: '', sets: [set(90, 6)] }] },
    { id: 'd', title: 'Pull', routineId: 'routine-pull', start: 9000000000, end: 9000003000, d: '2026-12-27', notes: '', exercises: [
      { name: 'Lat pulldown', notes: '', sets: [set(78, 6), set(73, 6)] }] }
  ];
}
const flat = ws => ws.map(w => w.exercises.map(e => e.sets.map(s => [w.d, w.title, e.name, s.kg, s.reps].join('|')))).flat(2).sort();

test('tidy merges same day and routine, keeps every set, and is idempotent', () => {
  const src = exportShape(), before = JSON.stringify(src);
  const out = G.tidy(src, null);
  assert.equal(JSON.stringify(src), before, 'input untouched');
  assert.deepEqual(out.map(w => w.d + ' ' + w.title), ['2026-12-24 Push', '2026-12-24 Pull', '2026-12-27 Pull']);
  assert.deepEqual(out[0].exercises.map(e => e.name), ['Incline dumbbell press', 'Chest fly', 'Dips']);
  assert.deepEqual(out[0].exercises[1].sets.map(s => s.kg), [86, 86, 90]);
  assert.equal(out[0].id, 'a'); assert.equal(out[0].end, 6000);
  assert.deepEqual(flat(out), flat(src));
  assert.deepEqual(G.tidy(out, null), out);
});

test('tidy folds an unfinished timed workout in, logged sets only', () => {
  const act = { id: 'z', title: 'Push', routineId: 'routine-push', start: 9100000000, end: null, d: '2026-12-28', notes: '', exercises: [
    { name: 'Bench press', notes: '', sets: [set(60, 8), set(60, 8, false)] }, { name: 'Dips', notes: '', sets: [set(0, 8, false)] }] };
  const out = G.tidy(exportShape(), act);
  const w = out[out.length - 1];
  assert.equal(w.d, '2026-12-28');
  assert.deepEqual(w.exercises.map(e => e.name + ':' + e.sets.length), ['Bench press:1']);
});

test('store.load tidies once, removes the active key and sets cut.gym.v2', () => {
  const st = fakeStorage();
  G.store.useStorage(st);
  st.setItem('cut.gym.workouts', JSON.stringify(exportShape()));
  st.setItem('cut.gym.active', JSON.stringify({ id: 'z', title: 'Workout', routineId: null, start: 9100000000, end: null, d: '2026-12-28', notes: '', exercises: [{ name: 'Squat', notes: '', sets: [set(100, 5)] }] }));
  const s = G.store.load();
  assert.equal(s.workouts.length, 4); assert.equal(s.active, null);
  assert.equal(st.m['cut.gym.active'], undefined); assert.equal(st.m['cut.gym.v2'], '1');
  assert.equal(JSON.parse(st.m['cut.gym.workouts']).length, 4);
  assert.deepEqual(G.store.load().workouts, s.workouts);
  G.store.useStorage(null);
});

test('newLog is empty, dated at local noon, and setField derives done from reps', () => {
  const r = G.defaultRoutines()[0];
  let w = G.newLog({ routine: r, d: '2026-12-28' });
  assert.equal(w.d, '2026-12-28'); assert.equal(new Date(w.start).getHours(), 12); assert.equal(w.routineId, r.id);
  assert.ok(w.exercises.every(e => e.sets.length === 2 && e.sets.every(s => s.kg === null && s.reps === null && s.done === false)));
  assert.equal(G.loggedCount(w), 0);
  const w1 = G.setField(w, 0, 0, { kg: 70 });
  assert.equal(w.exercises[0].sets[0].kg, null, 'input untouched');
  assert.equal(w1.exercises[0].sets[0].done, false);
  const w2 = G.setField(w1, 0, 0, { reps: 8 });
  assert.deepEqual(w2.exercises[0].sets[0], { type: 'normal', kg: 70, reps: 8, done: true });
  assert.equal(G.setField(w2, 0, 0, { reps: null }).exercises[0].sets[0].done, false);
  assert.equal(G.setField(w2, 0, 0, { reps: 2.5 }).exercises[0].sets[0].done, false);
  /* bodyweight: reps with no kg */
  const bw = G.setField(w, 1, 0, { reps: 7 }).exercises[1].sets[0];
  assert.deepEqual(bw, { type: 'normal', kg: 0, reps: 7, done: true });
  assert.equal(G.loggedCount(w2), 1);
  assert.equal(G.logAddSet(w, 0).exercises[0].sets.length, 3);
  assert.equal(G.logAddExercise(w, 'Zercher carry').exercises.slice(-1)[0].sets.length, 2);
});

test('previousForDay ignores not-done rows and the same day', () => {
  const ws = G.tidy(exportShape(), null);
  const today = G.setField(G.newLog({ routine: G.defaultRoutines()[0], d: '2026-12-27' }), 0, 0, { kg: 99 });   /* typed kg, no reps */
  const all = ws.concat([today]);
  assert.deepEqual(G.previousForDay(all, 'Lat pulldown', '2026-12-27').sets.map(s => s.kg + 'x' + s.reps), ['66x10', '73x6']);
  assert.equal(G.previousForDay(all, 'Lat pulldown', '2026-12-27').d, '2026-12-24');
  assert.deepEqual(G.previousForDay(all, 'Lat pulldown', '2026-12-28').sets.map(s => s.kg), [78, 73]);
  assert.equal(G.previousForDay(all, 'Lat pulldown', '2026-12-24'), null);
  assert.equal(G.previousForDay(all, 'Hammer curl', '2026-12-30'), null, 'empty rows are not history');
  assert.ok(!G.exercisesWithData(all).includes('Hammer curl'));
});

test('records on a day log compare with earlier days only', () => {
  const ws = G.tidy(exportShape(), null);
  let w = G.newLog({ routine: G.defaultRoutines()[0], d: '2026-12-25' });
  w = G.setField(G.setField(w, 0, 0, { kg: 75 }), 0, 0, { reps: 6 });
  assert.deepEqual(G.recordsForSet(ws.concat([w]), w, 0, 0).map(r => r.type).sort(), ['e1rm', 'setVolume', 'weight'].sort().filter(t => t !== 'setVolume' || 75 * 6 > 660));
});
