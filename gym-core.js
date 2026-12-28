/* Gym core: pure workout logic and storage for the Gym screen. No DOM.
   Works as a plain <script> (window.GymCore) and under node (module.exports). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.GymCore = api;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : null), function () {
  'use strict';

  var EXERCISES = {
    Chest: ['Bench press', 'Incline bench press', 'Incline dumbbell press', 'Dumbbell press', 'Chest fly', 'Dips'],
    Back: ['Lat pulldown', 'Pull-up', 'Seated cable row', 'Chest supported row', 'Seated row', 'Barbell row', 'Dumbbell row'],
    Shoulders: ['Overhead press', 'Dumbbell shoulder press', 'Lateral raise', 'Cable rear delt fly', 'Rear delt fly', 'Face pull'],
    Arms: ['Seated bicep curl', 'Barbell curl', 'Dumbbell curl', 'Hammer curl', 'Triceps rope pushdown', 'Triceps pushdown', 'Skull crusher', 'Overhead triceps extension'],
    Legs: ['Squat', 'Front squat', 'Hack squat', 'Smith machine squat', 'Goblet squat', 'Pendulum squat', 'Leg press',
      'Bulgarian split squat', 'Lunge', 'Walking lunge', 'Step-up', 'Leg extension', 'Leg curl', 'Seated leg curl', 'Lying leg curl',
      'Romanian deadlift', 'Stiff leg deadlift', 'Deadlift', 'Sumo deadlift', 'Hip thrust', 'Glute bridge', 'Glute kickback',
      'Hip abductor machine', 'Hip adductor machine', 'Calf raise', 'Standing calf raise', 'Seated calf raise', 'Leg press calf raise'],
    Core: ['Abs and core', 'Cable crunch', 'Hanging leg raise', 'Ab machine']
  };
  var SET_TYPES = ['normal', 'warmup', 'failure', 'drop'];
  var TYPE_LABEL = { normal: '', warmup: 'W', failure: 'F', drop: 'D' };
  var REC_LABEL = { weight: 'Heaviest weight', e1rm: 'Best estimated max', setVolume: 'Best set volume', reps: 'Most reps' };

  function defaultRoutines() {
    var mk = function (id, title, names) {
      return { id: id, title: title, exercises: names.map(function (n) { return { name: n, sets: 2 }; }) };
    };
    return [
      mk('routine-pull', 'Pull', ['Lat pulldown', 'Seated cable row', 'Chest supported row', 'Cable rear delt fly', 'Seated bicep curl', 'Hammer curl', 'Abs and core']),
      mk('routine-push', 'Push', ['Bench press', 'Incline dumbbell press', 'Chest fly', 'Lateral raise', 'Dumbbell shoulder press', 'Dips', 'Triceps rope pushdown', 'Abs and core'])
    ];
  }

  /* ---------- small helpers ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(v) {
    var d = v instanceof Date ? v : new Date(v);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function e1rm(kg, reps) { return reps <= 1 ? kg : kg * (1 + reps / 30); }
  function fmtKg(n) {
    if (!isNum(n)) return '';
    return String(Math.round(n * 100) / 100);
  }
  function fmtDuration(ms) {
    var m = Math.max(0, Math.floor((isNum(ms) ? ms : 0) / 6e4));
    var h = Math.floor(m / 60);
    return h ? h + 'h ' + pad(m % 60) + 'm' : m + 'm';
  }
  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function canComplete(s) {
    return !!s && isNum(s.kg) && s.kg >= 0 && isNum(s.reps) && s.reps >= 1 && Math.floor(s.reps) === s.reps;
  }
  function cloneSet(s) {
    return { type: SET_TYPES.indexOf(s.type) >= 0 ? s.type : 'normal', kg: isNum(s.kg) ? s.kg : null, reps: isNum(s.reps) ? s.reps : null, done: !!s.done };
  }
  function cloneEx(e) {
    return { name: e.name, notes: typeof e.notes === 'string' ? e.notes : '', sets: (e.sets || []).map(cloneSet) };
  }
  function cloneWorkout(w) {
    return {
      id: w.id, title: w.title, routineId: w.routineId == null ? null : w.routineId,
      start: w.start, end: w.end == null ? null : w.end, d: w.d,
      notes: typeof w.notes === 'string' ? w.notes : '',
      exercises: (w.exercises || []).map(cloneEx)
    };
  }
  function list(v) { return Array.isArray(v) ? v : []; }
  /* every set of one exercise inside one workout (an exercise may appear twice) */
  function setsOf(w, name) {
    var out = [];
    list(w && w.exercises).forEach(function (e) {
      if (e && e.name === name) list(e.sets).forEach(function (s) { out.push(s); });
    });
    return out;
  }
  /* a row counts everywhere only once it is logged (done) */
  function logged(s) { return !!s && s.done === true && canComplete(s); }
  function counts(s) { return logged(s) && s.type !== 'warmup'; }
  function loggedSetsOf(w, name) { return setsOf(w, name).filter(logged); }
  function noonOf(d) { var p = String(d).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0, 0).getTime(); }

  /* ---------- legacy migration ---------- */
  function migrateLegacy(sets) {
    var days = {}, order = [];
    list(sets).forEach(function (s, i) {
      if (!s || typeof s.ex !== 'string' || !s.ex) return;
      if (typeof s.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.d)) return;
      var kg = +s.kg, reps = Math.round(+s.reps);
      if (!isFinite(kg) || kg < 0 || !isFinite(reps) || reps < 1) return;
      if (!days[s.d]) { days[s.d] = []; order.push(s.d); }
      days[s.d].push({ ex: s.ex, kg: kg, reps: reps, t: isNum(+s.t) && +s.t > 0 ? +s.t : 0, i: i });
    });
    var out = order.map(function (d) {
      var rows = days[d].slice().sort(function (a, b) { return (a.t - b.t) || (a.i - b.i); });
      var ts = rows.map(function (r) { return r.t; }).filter(function (t) { return t > 0; });
      var p = d.split('-');
      var noon = new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0, 0).getTime();
      var start = ts.length ? Math.min.apply(null, ts) : noon;
      var end = ts.length ? Math.max.apply(null, ts) : start;
      var exs = [], idx = {};
      rows.forEach(function (r) {
        if (idx[r.ex] === undefined) { idx[r.ex] = exs.length; exs.push({ name: r.ex, notes: '', sets: [] }); }
        exs[idx[r.ex]].sets.push({ type: 'normal', kg: r.kg, reps: r.reps, done: true });
      });
      return { id: 'legacy-' + d, title: 'Workout', routineId: null, start: start, end: end, d: d, notes: '', exercises: exs };
    });
    return out.sort(function (a, b) { return a.start - b.start; });
  }

  /* ---------- previous values ---------- */
  function previousFor(workouts, name, beforeMs) {
    var best = null;
    list(workouts).forEach(function (w) {
      if (!w || !isNum(w.start) || !(w.start < beforeMs)) return;
      if (best && w.start <= best.start) return;
      if (loggedSetsOf(w, name).length) best = w;
    });
    if (!best) return null;
    return { d: best.d, start: best.start, sets: loggedSetsOf(best, name).map(cloneSet) };
  }
  /* what was logged for this exercise on the most recent EARLIER day (the same day never counts) */
  function previousForDay(workouts, name, d) {
    var bestD = null;
    list(workouts).forEach(function (w) {
      if (!w || typeof w.d !== 'string' || !(w.d < d)) return;
      if (bestD && w.d <= bestD) return;
      if (loggedSetsOf(w, name).length) bestD = w.d;
    });
    if (!bestD) return null;
    var sets = [];
    list(workouts).slice().filter(function (w) { return w && w.d === bestD; })
      .sort(function (a, b) { return (a.start || 0) - (b.start || 0); })
      .forEach(function (w) { loggedSetsOf(w, name).forEach(function (s) { sets.push(cloneSet(s)); }); });
    return { d: bestD, sets: sets };
  }

  /* ---------- the day log: no clock, no tick; a row is logged once it has reps ---------- */
  function emptyRows(n) {
    var rows = [];
    for (var i = 0; i < Math.max(n | 0, 1); i++) rows.push({ type: 'normal', kg: null, reps: null, done: false });
    return rows;
  }
  function newLog(opts) {
    opts = opts || {};
    var routine = opts.routine || null, d = opts.d || isoDate(Date.now());
    return {
      id: uid('w'), title: routine && routine.title ? routine.title : 'Workout',
      routineId: routine ? routine.id : null, start: noonOf(d), end: null, d: d, notes: '',
      exercises: list(routine && routine.exercises).map(function (e) {
        return { name: e.name, notes: '', sets: emptyRows(isNum(e.sets) ? Math.floor(e.sets) : 1) };
      })
    };
  }
  function logAddExercise(w, name, n) {
    var a = cloneWorkout(w);
    a.exercises.push({ name: name, notes: '', sets: emptyRows(n || 2) });
    return a;
  }
  function logAddSet(w, exIndex) {
    var a = cloneWorkout(w), e = a.exercises[exIndex];
    if (e) e.sets.push({ type: 'normal', kg: null, reps: null, done: false });
    return a;
  }
  /* patch {kg?, reps?}: done follows reps; reps with no kg is bodyweight (kg 0) */
  function setField(w, exIndex, setIndex, patch) {
    var a = cloneWorkout(w), e = a.exercises[exIndex], s = e && e.sets[setIndex];
    if (!s || !patch) return a;
    if ('kg' in patch) s.kg = isNum(patch.kg) && patch.kg >= 0 ? patch.kg : null;
    if ('reps' in patch) s.reps = isNum(patch.reps) ? patch.reps : null;
    s.done = isNum(s.reps) && s.reps >= 1 && Math.floor(s.reps) === s.reps;
    if (s.done && !isNum(s.kg)) s.kg = 0;
    return a;
  }
  function loggedCount(w) {
    var n = 0;
    list(w && w.exercises).forEach(function (e) { list(e && e.sets).forEach(function (s) { if (logged(s)) n++; }); });
    return n;
  }
  /* One-time tidy: one log per day and routine; an unfinished timed workout is folded in. Safe to run twice. */
  function tidy(workouts, active) {
    var all = list(workouts).map(cloneWorkout);
    if (active && Array.isArray(active.exercises)) {
      var a = cloneWorkout(active);
      a.exercises = a.exercises.map(function (e) { e.sets = e.sets.filter(logged); return e; }).filter(function (e) { return e.sets.length; });
      if (a.exercises.length && !all.some(function (w) { return w.id === a.id; })) {
        if (typeof a.d !== 'string') a.d = isoDate(a.start);
        all.push(a);
      }
    }
    all.sort(function (x, y) { return (x.start || 0) - (y.start || 0); });
    var out = [], at = {};
    all.forEach(function (w) {
      var k = w.d + '\u0000' + (w.routineId || '') + '\u0000' + (w.title || '');
      if (at[k] === undefined) { at[k] = out.length; out.push(w); return; }
      var t = out[at[k]];
      w.exercises.forEach(function (e) {
        var same = null;
        t.exercises.forEach(function (x) { if (x.name === e.name) same = x; });
        if (same) { e.sets.forEach(function (s) { same.sets.push(s); }); if (!same.notes && e.notes) same.notes = e.notes; }
        else t.exercises.push(e);
      });
      if (isNum(w.end) && (!isNum(t.end) || w.end > t.end)) t.end = w.end;
      if (!t.notes && w.notes) t.notes = w.notes;
    });
    return out;
  }
  function prefillRows(workouts, name, beforeMs, n) {
    var prev = previousFor(workouts, name, beforeMs), rows = [];
    for (var i = 0; i < n; i++) {
      var p = prev && prev.sets.length ? prev.sets[Math.min(i, prev.sets.length - 1)] : null;
      var inRange = prev && i < prev.sets.length;
      rows.push({
        type: p && inRange && p.type === 'warmup' ? 'warmup' : 'normal',
        kg: p && isNum(p.kg) ? p.kg : null,
        reps: p && isNum(p.reps) ? p.reps : null,
        done: false
      });
    }
    return rows;
  }

  /* ---------- the active workout ---------- */
  function startWorkout(opts) {
    opts = opts || {};
    var routine = opts.routine || null, now = isNum(opts.now) ? opts.now : Date.now();
    return {
      id: uid('w'), title: routine && routine.title ? routine.title : 'Workout',
      routineId: routine ? routine.id : null, start: now, end: null, d: isoDate(now), notes: '',
      exercises: list(routine && routine.exercises).map(function (e) {
        var n = Math.max(isNum(e.sets) ? Math.floor(e.sets) : 0, 1);
        return { name: e.name, notes: '', sets: prefillRows(opts.workouts, e.name, now, n) };
      })
    };
  }
  function addExercise(active, name, workouts) {
    var a = cloneWorkout(active);
    a.exercises.push({ name: name, notes: '', sets: prefillRows(workouts, name, a.start, 2) });
    return a;
  }
  function removeExercise(active, exIndex) {
    var a = cloneWorkout(active);
    if (exIndex >= 0 && exIndex < a.exercises.length) a.exercises.splice(exIndex, 1);
    return a;
  }
  function moveExercise(active, exIndex, dir) {
    var a = cloneWorkout(active), j = exIndex + (dir < 0 ? -1 : 1);
    if (exIndex < 0 || exIndex >= a.exercises.length || j < 0 || j >= a.exercises.length) return a;
    var t = a.exercises[exIndex]; a.exercises[exIndex] = a.exercises[j]; a.exercises[j] = t;
    return a;
  }
  function addSet(active, exIndex) {
    var a = cloneWorkout(active), e = a.exercises[exIndex];
    if (!e) return a;
    var last = e.sets[e.sets.length - 1];
    e.sets.push({ type: 'normal', kg: last ? last.kg : null, reps: last ? last.reps : null, done: false });
    return a;
  }
  function removeSet(active, exIndex, setIndex) {
    var a = cloneWorkout(active), e = a.exercises[exIndex];
    if (e && setIndex >= 0 && setIndex < e.sets.length) e.sets.splice(setIndex, 1);
    return a;
  }
  function updateSet(active, exIndex, setIndex, patch) {
    var a = cloneWorkout(active), e = a.exercises[exIndex], s = e && e.sets[setIndex];
    if (!s || !patch) return a;
    if ('kg' in patch) s.kg = isNum(patch.kg) ? patch.kg : null;
    if ('reps' in patch) s.reps = isNum(patch.reps) ? patch.reps : null;
    if ('type' in patch && SET_TYPES.indexOf(patch.type) >= 0) s.type = patch.type;
    if (s.done && !canComplete(s)) s.done = false;
    return a;
  }

  /* ---------- records ---------- */
  function rec(type, value) { return { type: type, value: value, label: REC_LABEL[type] }; }
  /* which records does `s` earn against the earlier sets in `prior` (already filtered to counting sets) */
  function recordsAgainst(s, prior) {
    if (!counts(s) || !prior.length) return [];
    if (s.kg === 0) {
      var bw = prior.filter(function (p) { return p.kg === 0; });
      if (!bw.length) return [];
      var mr = Math.max.apply(null, bw.map(function (p) { return p.reps; }));
      return s.reps > mr ? [rec('reps', s.reps)] : [];
    }
    var out = [];
    var mk = Math.max.apply(null, prior.map(function (p) { return p.kg; }));
    var me = Math.max.apply(null, prior.map(function (p) { return e1rm(p.kg, p.reps); }));
    var mv = Math.max.apply(null, prior.map(function (p) { return p.kg * p.reps; }));
    if (s.kg > mk) out.push(rec('weight', s.kg));
    if (e1rm(s.kg, s.reps) > me + 1e-9) out.push(rec('e1rm', e1rm(s.kg, s.reps)));
    if (s.kg * s.reps > mv) out.push(rec('setVolume', s.kg * s.reps));
    return out;
  }
  function historySets(workouts, name, skipId, beforeD) {
    var out = [];
    list(workouts).forEach(function (w) {
      if (!w || w.id === skipId) return;
      if (beforeD && typeof w.d === 'string' && !(w.d < beforeD)) return;
      setsOf(w, name).forEach(function (s) { if (counts(s)) out.push(s); });
    });
    return out;
  }
  function recordsForSet(workouts, active, exIndex, setIndex) {
    var e = active && list(active.exercises)[exIndex], s = e && list(e.sets)[setIndex];
    if (!s || !counts(s)) return [];
    var hist = historySets(workouts, e.name, active.id, typeof active.d === 'string' ? active.d : null);
    if (!hist.length) return [];                       /* first time this exercise is logged */
    var prior = hist.slice();
    list(active.exercises).forEach(function (x, xi) {
      if (!x || x.name !== e.name) return;
      list(x.sets).forEach(function (o, oi) {
        if (xi === exIndex && oi === setIndex) return;
        if (o.done && counts(o)) prior.push(o);
      });
    });
    return recordsAgainst(s, prior);
  }
  function toggleDone(active, exIndex, setIndex, workouts) {
    var a = cloneWorkout(active), e = a.exercises[exIndex], s = e && e.sets[setIndex];
    if (!s) return { active: a, records: [] };
    if (s.done) { s.done = false; return { active: a, records: [] }; }
    if (!canComplete(s)) return { active: a, records: [] };
    s.done = true;
    return { active: a, records: recordsForSet(workouts, a, exIndex, setIndex) };
  }

  /* ---------- finishing ---------- */
  function workoutVolume(w) {
    var v = 0;
    list(w && w.exercises).forEach(function (e) {
      list(e && e.sets).forEach(function (s) { if (s && s.done && counts(s)) v += s.kg * s.reps; });
    });
    return v;
  }
  function finishWorkout(active, now, workouts) {
    if (!active) return null;
    var w = cloneWorkout(active), nSets = 0;
    w.exercises = w.exercises.map(function (e) {
      e.sets = e.sets.filter(function (s) { return s.done && canComplete(s); });
      nSets += e.sets.length;
      return e;
    }).filter(function (e) { return e.sets.length; });
    if (!nSets) return null;
    w.end = isNum(now) ? now : Date.now();

    /* records, set by set in the order they sit in the workout; keep the best of each type per exercise */
    var seen = {}, best = {}, order = [];
    w.exercises.forEach(function (e) {
      var hist = historySets(workouts, e.name, w.id);
      if (!seen[e.name]) seen[e.name] = [];
      e.sets.forEach(function (s) {
        if (!counts(s)) return;
        if (hist.length) {
          recordsAgainst(s, hist.concat(seen[e.name])).forEach(function (r) {
            var k = e.name + '\u0000' + r.type;
            if (!best[k]) order.push(k);
            best[k] = { name: e.name, type: r.type, label: r.label, value: r.value };
          });
        }
        seen[e.name].push(s);
      });
    });
    return {
      workout: w,
      summary: {
        durationMs: Math.max(0, w.end - w.start),
        volume: workoutVolume(w),
        sets: nSets,
        exercises: w.exercises.length,
        records: order.map(function (k) { return best[k]; })
      }
    };
  }

  /* ---------- routines ---------- */
  function doneCount(e) {
    return list(e && e.sets).filter(function (s) { return s && s.done; }).length;
  }
  function routineChanged(routine, workout) {
    var r = list(routine && routine.exercises), w = list(workout && workout.exercises);
    if (r.length !== w.length) return true;
    for (var i = 0; i < r.length; i++) {
      if (r[i].name !== w[i].name || r[i].sets !== doneCount(w[i])) return true;
    }
    return false;
  }
  function routineFromWorkout(workout, id, title) {
    return {
      id: id || uid('r'),
      title: title || (workout && workout.title) || 'Routine',
      exercises: list(workout && workout.exercises).map(function (e) {
        return { name: e.name, sets: Math.max(doneCount(e) || list(e.sets).length, 1) };
      })
    };
  }

  /* ---------- history and statistics ---------- */
  function exerciseStats(workouts, name) {
    var sessions = [];
    list(workouts).slice().filter(function (w) { return w && isNum(w.start); })
      .sort(function (a, b) { return a.start - b.start; })
      .forEach(function (w) {
        var all = setsOf(w, name).filter(logged);
        if (!all.length) return;
        var pool = all.filter(counts);
        var real = pool.length > 0;
        if (!real) pool = all;                          /* a session of warm-ups only still shows up */
        var top = pool[0], e = 0, bsv = 0, vol = 0, mr = 0;
        pool.forEach(function (s) {
          if (s.kg > top.kg || (s.kg === top.kg && s.reps > top.reps)) top = s;
          e = Math.max(e, e1rm(s.kg, s.reps));
          bsv = Math.max(bsv, s.kg * s.reps);
          vol += s.kg * s.reps;
          mr = Math.max(mr, s.reps);
        });
        sessions.push({
          d: w.d, start: w.start, sets: all.map(cloneSet), top: { kg: top.kg, reps: top.reps },
          e1rm: e, bestSetVol: bsv, sessionVol: vol, maxReps: mr, records: [], _real: real
        });
      });
    if (!sessions.length) return null;

    var best = { weight: null, e1rm: null, setVol: null, sessionVol: null }, bwReps = null, any = false;
    sessions.forEach(function (s) {
      var recs = [];
      if (s._real) {
        var weighted = s.top.kg > 0;
        if (any && weighted) {
          if (!best.weight || s.top.kg > best.weight.kg) recs.push(rec('weight', s.top.kg));
          if (!best.e1rm || s.e1rm > best.e1rm.value + 1e-9) recs.push(rec('e1rm', s.e1rm));
          if (!best.setVol || s.bestSetVol > best.setVol.value) recs.push(rec('setVolume', s.bestSetVol));
        }
        if (any && !weighted && bwReps !== null && s.maxReps > bwReps) recs.push(rec('reps', s.maxReps));
        if (!weighted) bwReps = bwReps === null ? s.maxReps : Math.max(bwReps, s.maxReps);
        if (!best.weight || s.top.kg > best.weight.kg) best.weight = { kg: s.top.kg, reps: s.top.reps, d: s.d };
        if (!best.e1rm || s.e1rm > best.e1rm.value + 1e-9) best.e1rm = { value: s.e1rm, d: s.d };
        if (!best.setVol || s.bestSetVol > best.setVol.value) best.setVol = { value: s.bestSetVol, d: s.d };
        if (!best.sessionVol || s.sessionVol > best.sessionVol.value) best.sessionVol = { value: s.sessionVol, d: s.d };
        any = true;
      }
      s.records = recs;
      delete s._real;
    });
    if (!any) {                                         /* only warm-ups ever logged: fall back to them */
      var f = sessions[0];
      sessions.forEach(function (s) { if (s.top.kg > f.top.kg) f = s; });
      best.weight = { kg: f.top.kg, reps: f.top.reps, d: f.d };
      best.e1rm = { value: f.e1rm, d: f.d };
      best.setVol = { value: f.bestSetVol, d: f.d };
      best.sessionVol = { value: f.sessionVol, d: f.d };
    }
    return { sessions: sessions, best: best };
  }
  function exercisesWithData(workouts) {
    var last = {};
    list(workouts).forEach(function (w) {
      if (!w || !isNum(w.start)) return;
      list(w.exercises).forEach(function (e) {
        if (!e || typeof e.name !== 'string' || !list(e.sets).some(logged)) return;
        if (last[e.name] === undefined || w.start > last[e.name]) last[e.name] = w.start;
      });
    });
    return Object.keys(last).sort(function (a, b) { return (last[b] - last[a]) || (a < b ? -1 : 1); });
  }
  function workoutsByDate(workouts) {
    var by = {};
    list(workouts).slice().filter(function (w) { return w && typeof w.d === 'string'; })
      .sort(function (a, b) { return (a.start || 0) - (b.start || 0); })
      .forEach(function (w) { (by[w.d] = by[w.d] || []).push(w); });
    return by;
  }

  /* ---------- storage ---------- */
  var K = { workouts: 'cut.gym.workouts', active: 'cut.gym.active', routines: 'cut.gym.routines', custom: 'cut.gym.custom', legacy: 'cut.gym.sets', migrated: 'cut.gym.migrated', v2: 'cut.gym.v2' };
  var custom = null;
  function storage() {
    if (custom) return custom;
    try { if (typeof localStorage !== 'undefined') return localStorage; } catch (e) { /* blocked */ }
    return null;
  }
  function rawGet(k) { try { var s = storage(); return s ? s.getItem(k) : null; } catch (e) { return null; } }
  function rawSet(k, v) { try { var s = storage(); if (s) { s.setItem(k, v); return true; } } catch (e) { /* full or blocked */ } return false; }
  function rawDel(k) { try { var s = storage(); if (s) s.removeItem(k); } catch (e) { /* blocked */ } }
  function jsonGet(k) {
    var v = rawGet(k);
    if (v === null || v === undefined) return undefined;
    try { return JSON.parse(v); } catch (e) { return undefined; }
  }
  function jsonSet(k, v) { try { return rawSet(k, JSON.stringify(v)); } catch (e) { return false; } }
  function okWorkout(w) { return !!w && typeof w === 'object' && Array.isArray(w.exercises) && isNum(w.start); }
  function okEx(x) { return !!x && typeof x === 'object' && typeof x.name === 'string' && Array.isArray(x.sets); }
  /* Stored data can come from an imported file: keep only well-formed parts. */
  function cleanWorkout(w) {
    var exs = w.exercises.filter(okEx);
    var same = exs.length === w.exercises.length && exs.every(function (x) { return x.sets.every(function (s) { return s && typeof s === 'object'; }); });
    if (same) return w;
    return Object.assign({}, w, { exercises: exs.map(function (x) {
      return Object.assign({}, x, { sets: x.sets.filter(function (s) { return s && typeof s === 'object'; }) });
    }) });
  }
  function cleanRoutine(r) {
    return Object.assign({}, r, { exercises: r.exercises.filter(function (x) { return x && typeof x === 'object' && typeof x.name === 'string'; })
      .map(function (x) { var n = Math.round(Number(x.sets)); return { name: x.name, sets: n >= 1 ? Math.min(n, 10) : 1 }; }) });
  }
  function okRoutine(r) { return !!r && typeof r === 'object' && typeof r.title === 'string' && Array.isArray(r.exercises); }

  var store = {
    useStorage: function (obj) { custom = obj || null; },
    load: function () {
      var rawW = rawGet(K.workouts), parsedW = jsonGet(K.workouts);
      var workouts = list(parsedW).filter(okWorkout).map(cleanWorkout);
      /* Unreadable or partly unreadable history: keep the original text aside before anything overwrites it. */
      if (rawW && (!Array.isArray(parsedW) || parsedW.length !== workouts.length)) rawSet(K.workouts + '.rescue', rawW);
      if (rawGet(K.migrated) !== '1') {
        var legacy = jsonGet(K.legacy);
        if (Array.isArray(legacy) && legacy.length) {
          var have = {};
          workouts.forEach(function (w) { have[w.id] = 1; });
          var add = migrateLegacy(legacy).filter(function (w) { return !have[w.id]; });
          var wrote = true;
          if (add.length) { workouts = workouts.concat(add); wrote = jsonSet(K.workouts, workouts); }
          if (wrote) rawSet(K.migrated, '1');
        }
      }
      var active = jsonGet(K.active);
      active = okWorkout(active) ? cleanWorkout(active) : null;
      if (rawGet(K.v2) !== '1') {
        var tidied = tidy(workouts, active), ok2 = true;
        if (workouts.length || active) ok2 = jsonSet(K.workouts, tidied);
        if (ok2) { workouts = tidied; rawDel(K.active); active = null; rawSet(K.v2, '1'); }
      }
      var routines = jsonGet(K.routines);
      if (Array.isArray(routines)) routines = routines.filter(okRoutine).map(cleanRoutine);
      else { routines = defaultRoutines(); jsonSet(K.routines, routines); }
      var names = list(jsonGet(K.custom)).filter(function (x) { return typeof x === 'string' && x.trim(); })
        .map(function (x) { return x.trim(); });
      return { workouts: workouts, active: active, routines: routines, custom: names };
    },
    saveWorkouts: function (w) { return jsonSet(K.workouts, list(w)); },
    saveActive: function (w) { if (w) return jsonSet(K.active, w); rawDel(K.active); return true; },
    saveRoutines: function (r) { jsonSet(K.routines, list(r)); },
    saveCustom: function (c) { jsonSet(K.custom, list(c)); }
  };

  return {
    EXERCISES: EXERCISES, SET_TYPES: SET_TYPES, TYPE_LABEL: TYPE_LABEL,
    defaultRoutines: defaultRoutines, isoDate: isoDate, e1rm: e1rm,
    migrateLegacy: migrateLegacy, previousFor: previousFor, startWorkout: startWorkout,
    addExercise: addExercise, removeExercise: removeExercise, moveExercise: moveExercise,
    addSet: addSet, removeSet: removeSet, updateSet: updateSet,
    canComplete: canComplete, toggleDone: toggleDone, recordsForSet: recordsForSet,
    finishWorkout: finishWorkout, routineChanged: routineChanged, routineFromWorkout: routineFromWorkout,
    previousForDay: previousForDay, newLog: newLog, logAddExercise: logAddExercise, logAddSet: logAddSet,
    setField: setField, loggedCount: loggedCount, isLogged: logged, tidy: tidy,
    exerciseStats: exerciseStats, exercisesWithData: exercisesWithData, workoutsByDate: workoutsByDate,
    workoutVolume: workoutVolume, fmtKg: fmtKg, fmtDuration: fmtDuration, store: store
  };
});
