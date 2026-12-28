/* CutChart: one small line chart used by the Weight screen and the Gym progress views.
   window.CutChart.line(el, opts) -> { update(opts), destroy() }   No dependencies. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var DAY = 864e5;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var seq = 0;

  function ts(iso) { var p = String(iso).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function dShort(t) { var d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; }
  function dLong(t) { var d = new Date(t); return WD[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function f1(n) { return (Math.round(n * 10) / 10).toFixed(1); }

  function clean(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (p) { return p && /^\d{4}-\d{2}-\d{2}$/.test(p.t) && typeof p.v === 'number' && isFinite(p.v); })
      .map(function (p) { return { t: p.t, x: ts(p.t), v: p.v, note: p.note || '' }; })
      .sort(function (a, b) { return a.x - b.x; });
  }

  /* y axis: padded to the data, 3 to 5 round ticks, never from zero */
  function scaleY(min, max, decimals) {
    var minStep = Math.pow(10, -decimals);
    var span = max - min, step, lo, hi, k;
    if (span < minStep / 2) {               /* identical values: a centred, level line */
      step = decimals > 0 ? 0.5 : 1;
      if (Math.abs(min) >= 200) step = Math.pow(10, Math.floor(Math.log(Math.abs(min)) / Math.LN10) - 1);
      return { lo: min - 2 * step, hi: min + 2 * step, step: step, first: min - 2 * step };
    }
    var raw = span * 1.3 / 3;
    var pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var nice = [1, 2, 2.5, 5, 10], i = 0;
    while (i < nice.length - 1 && nice[i] * pow < raw) i++;
    step = Math.max(nice[i] * pow, minStep);
    for (k = 0; k < 6; k++) {
      var pad = Math.max(span * 0.12, step * 0.15);
      lo = Math.floor((min - pad) / step + 1e-9) * step;
      hi = Math.ceil((max + pad) / step - 1e-9) * step;
      if (Math.round((hi - lo) / step) <= 4) break;
      i++; if (i >= nice.length) { i = 1; pow *= 10; }
      step = Math.max(nice[i] * pow, minStep);
    }
    return { lo: lo, hi: hi, step: step, first: lo };
  }
  function tickText(v, step, decimals) {
    var d = decimals;
    if (Math.abs(step - Math.round(step)) < 1e-9 && Math.abs(v - Math.round(v)) < 1e-9) d = 0;
    else if (Math.abs(step * 10 - Math.round(step * 10)) > 1e-9) d = Math.max(d, 2);
    else d = Math.max(d, 1);
    return v.toFixed(d);
  }

  /* monotone cubic through the points (no overshoot between readings) */
  function path(pts) {
    var n = pts.length;
    if (!n) return '';
    if (n === 1) return 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    var dx = [], m = [], t = [], i;
    for (i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = dx[i] ? (pts[i + 1][1] - pts[i][1]) / dx[i] : 0; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (i = 1; i < n - 1; i++) {
      if (m[i - 1] * m[i] <= 0) t[i] = 0;
      else { var w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1]; t[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]); }
    }
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (i = 0; i < n - 1; i++) {
      var h = dx[i] / 3;
      d += 'C' + (pts[i][0] + h).toFixed(1) + ' ' + (pts[i][1] + t[i] * h).toFixed(1) + ' ' +
        (pts[i + 1][0] - h).toFixed(1) + ' ' + (pts[i + 1][1] - t[i + 1] * h).toFixed(1) + ' ' +
        pts[i + 1][0].toFixed(1) + ' ' + pts[i + 1][1].toFixed(1);
    }
    return d;
  }

  function line(el, options) {
    if (!el) return { update: function () {}, destroy: function () {} };
    if (el.__cutChart) el.__cutChart.destroy();
    var id = 'cc' + (++seq);
    var o = {}, all = [], avgAll = [], range = 'all', sel = -1, width = 0, marked = false;
    var view = [], px = [], py = [], geo = null, raf = 0, pending = null, box = null, dead = false;
    var svg, guide, dot, rDate, rVal, rChg;

    el.classList.add('cc');

    function fmt(v) { return v.toFixed(o.decimals); }
    function unit() { return o.unit ? ' ' + o.unit : ''; }

    function setOpts(n) {
      n = n || {};
      o = {
        unit: n.unit == null ? '' : String(n.unit),
        avgLabel: n.avgLabel || '', label: n.label || '',
        goal: typeof n.goal === 'number' && isFinite(n.goal) ? n.goal : null, goalLabel: n.goalLabel || 'Goal',
        ranges: n.ranges, empty: n.empty || 'Nothing to chart yet.', one: n.one || '',
        decimals: typeof n.decimals === 'number' ? Math.max(0, Math.min(3, n.decimals)) : 1
      };
      all = clean(n.points); avgAll = clean(n.avg);
      sel = -1; marked = false;
    }

    function visible() {
      if (!all.length) return [];
      if (range === 'all') return all;
      var from = all[all.length - 1].x - (range === '4w' ? 28 : 56) * DAY;
      var v = all.filter(function (p) { return p.x >= from; });
      return v.length ? v : all.slice(-1);
    }

    function render() {
      if (dead) return;
      width = Math.max(240, Math.round(el.clientWidth || 340));
      if (!all.length) { el.innerHTML = '<p class="cc-empty">' + esc(o.empty) + '</p>'; svg = null; return; }
      var spanDays = (all[all.length - 1].x - all[0].x) / DAY;
      var showRanges = o.ranges === false ? false : spanDays > 28;
      if (!showRanges) range = 'all';
      view = visible();
      var n = view.length;
      var x0 = view[0].x, x1 = view[n - 1].x;
      var avg = avgAll.filter(function (p) { return p.x >= x0 && p.x <= x1; });

      var W = width, H = W < 420 ? 214 : 236, L = 40, R = 16, T = 26, B = 26;
      var vals = view.map(function (p) { return p.v; }).concat(avg.map(function (p) { return p.v; }));
      var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
      var goalIn = false;
      if (o.goal !== null) {                 /* only stretch to the goal when that keeps the data readable */
        var sp = Math.max(max - min, Math.pow(10, -o.decimals) * 5);
        if (o.goal >= min - sp * 1.5 && o.goal <= max + sp * 1.5) { goalIn = true; min = Math.min(min, o.goal); max = Math.max(max, o.goal); }
      }
      var ys = scaleY(min, max, o.decimals);
      var X = function (t) { return x1 === x0 ? L + (W - L - R) / 2 : L + (W - L - R) * (t - x0) / (x1 - x0); };
      var Y = function (v) { return T + (H - T - B) * (ys.hi - v) / (ys.hi - ys.lo); };
      px = view.map(function (p) { return X(p.x); }); py = view.map(function (p) { return Y(p.v); });
      geo = { W: W, H: H, L: L, R: R, T: T, B: B };

      var g = '<defs><linearGradient id="' + id + 'g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="cc-g0"/><stop offset="1" class="cc-g1"/></linearGradient></defs>';
      var k, v, steps = Math.round((ys.hi - ys.lo) / ys.step);
      for (k = 0; k <= steps; k++) {
        v = ys.lo + k * ys.step;
        g += '<line class="cc-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/>' +
          '<text class="cc-yl" x="' + (L - 7) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + tickText(v, ys.step, o.decimals) + '</text>';
      }
      /* x labels: first and last always, a few in between where there is room */
      var labels = [], innerW = W - L - R;
      if (x1 === x0) labels.push({ x: X(x0), s: dShort(x0), a: 'middle' });
      else {
        labels.push({ x: L, s: dShort(x0), a: 'start' });
        var slots = Math.max(0, Math.min(3, Math.floor(innerW / 84) - 1)), seen = {};
        seen[dShort(x0)] = 1; seen[dShort(x1)] = 1;
        for (k = 1; k <= slots; k++) {
          var tt = Math.round((x0 + (x1 - x0) * k / (slots + 1)) / DAY) * DAY, s = dShort(tt), xx = X(tt);
          if (seen[s] || xx - L < 52 || W - R - xx < 52) continue;
          seen[s] = 1; labels.push({ x: xx, s: s, a: 'middle' });
          g += '<line class="cc-tick" x1="' + xx.toFixed(1) + '" x2="' + xx.toFixed(1) + '" y1="' + (H - B) + '" y2="' + (H - B + 4) + '"/>';
        }
        labels.push({ x: W - R, s: dShort(x1), a: 'end' });
      }
      labels.forEach(function (l) { g += '<text class="cc-xl" x="' + l.x.toFixed(1) + '" y="' + (H - 7) + '" text-anchor="' + l.a + '">' + l.s + '</text>'; });

      if (goalIn) {
        g += '<line class="cc-goal" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(o.goal).toFixed(1) + '" y2="' + Y(o.goal).toFixed(1) + '"/>';
      }
      var pts = px.map(function (x, i) { return [x, py[i]]; });
      if (n > 1) {
        var d = path(pts);
        g += '<path class="cc-area" fill="url(#' + id + 'g)" d="' + d + 'L' + px[n - 1].toFixed(1) + ' ' + (H - B) + 'L' + px[0].toFixed(1) + ' ' + (H - B) + 'Z"/>';
        if (avg.length > 1) g += '<path class="cc-avg" d="' + path(avg.map(function (p) { return [X(p.x), Y(p.v)]; })) + '"/>';
        g += '<path class="cc-line" d="' + d + '"/>';
      } else {
        g += '<line class="cc-level" x1="' + L + '" x2="' + (W - R) + '" y1="' + py[0].toFixed(1) + '" y2="' + py[0].toFixed(1) + '"/>';
      }
      var ms = n > 45 ? 0 : n > 22 ? 5 : 8;
      if (ms) for (k = 0; k < n; k++) g += '<rect class="cc-pt" x="' + (px[k] - ms / 2).toFixed(1) + '" y="' + (py[k] - ms / 2).toFixed(1) + '" width="' + ms + '" height="' + ms + '"/>';
      /* last value, kept inside the plot */
      var lx = px[n - 1], ly = py[n - 1], above = ly - T > 20;
      g += '<rect class="cc-pt cc-last" x="' + (lx - 5).toFixed(1) + '" y="' + (ly - 5).toFixed(1) + '" width="10" height="10"/>';
      g += '<text class="cc-lbl" x="' + (n === 1 ? lx : Math.min(lx + 2, W - 2)).toFixed(1) + '" y="' + (above ? ly - 11 : ly + 24).toFixed(1) + '" text-anchor="' + (n === 1 ? 'middle' : 'end') + '">' + fmt(view[n - 1].v) + '</text>';
      g += '<line class="cc-guide" y1="' + T + '" y2="' + (H - B) + '" x1="0" x2="0" style="display:none"/>' +
        '<rect class="cc-dot" width="14" height="14" x="0" y="0" style="display:none"/>' +
        '<rect class="cc-hit" x="0" y="0" width="' + W + '" height="' + H + '"/>';

      var first = view[0], last = view[n - 1];
      var aria = n === 1 ? fmt(last.v) + unit() + ' on ' + dLong(last.x)
        : n + ' readings from ' + dLong(first.x) + ' to ' + dLong(last.x) + ', ' + fmt(first.v) + ' to ' + fmt(last.v) + unit();
      var html = '';
      html += '<div class="cc-top"><div class="cc-read" aria-live="polite"><span class="cc-rd"></span><b class="cc-rv"></b><span class="cc-rc"></span></div></div>';
      html += '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(aria) + '">' + g + '</svg>';
      var leg = '';
      if (o.label) leg += '<span><i class="cc-k1"></i>' + esc(o.label) + '</span>';
      if (o.avgLabel && avg.length > 1) leg += '<span><i class="cc-k2"></i>' + esc(o.avgLabel) + '</span>';
      if (o.goal !== null) leg += '<span><i class="cc-k3"></i>' + esc(o.goalLabel) + ' ' + fmt(o.goal) + unit() + (goalIn ? '' : ', off this scale') + '</span>';
      var chips = '';
      if (showRanges) {
        chips = '<div class="cc-ranges" role="group" aria-label="Time range">' + [['4w', '4W'], ['8w', '8W'], ['all', 'All']].map(function (r) {
          return '<button type="button" data-r="' + r[0] + '" aria-pressed="' + (range === r[0]) + '">' + r[1] + '</button>';
        }).join('') + '</div>';
      }
      if (leg || chips) html += '<div class="cc-foot"><div class="cc-legend">' + leg + '</div>' + chips + '</div>';
      if (n === 1 && all.length === 1 && o.one) html += '<p class="cc-one">' + esc(o.one) + '</p>';
      el.innerHTML = html;

      svg = el.querySelector('svg'); guide = el.querySelector('.cc-guide'); dot = el.querySelector('.cc-dot');
      rDate = el.querySelector('.cc-rd'); rVal = el.querySelector('.cc-rv'); rChg = el.querySelector('.cc-rc');
      svg.addEventListener('pointerdown', down);
      svg.addEventListener('pointermove', move);
      svg.addEventListener('pointerup', up);
      svg.addEventListener('pointercancel', up);
      if (sel < 0 || sel >= n) { sel = n - 1; marked = false; }
      show();
    }

    function show() {
      var p = view[sel]; if (!p) return;
      rDate.textContent = dLong(p.x) + (p.note ? ', ' + p.note : '');
      rVal.textContent = fmt(p.v) + unit();
      var txt = '', cls = 'cc-rc';
      if (sel > 0) {
        var prev = view[sel - 1], dv = p.v - prev.v, lim = Math.pow(10, -o.decimals) / 2;
        if (Math.abs(dv) < lim) txt = 'level with ' + dShort(prev.x);
        else { txt = (dv < 0 ? '\u2212' : '+') + fmt(Math.abs(dv)) + ' since ' + dShort(prev.x); cls += dv < 0 ? ' is-down' : ' is-up'; }
      } else txt = view.length > 1 ? 'first reading' : '';
      rChg.textContent = txt; rChg.className = cls;
      if (marked) {
        guide.setAttribute('x1', px[sel].toFixed(1)); guide.setAttribute('x2', px[sel].toFixed(1));
        dot.setAttribute('x', (px[sel] - 7).toFixed(1)); dot.setAttribute('y', (py[sel] - 7).toFixed(1));
        guide.style.display = ''; dot.style.display = '';
      } else { guide.style.display = 'none'; dot.style.display = 'none'; }
    }
    function nearest(x) {
      var lo = 0, hi = px.length - 1;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (px[mid] < x) lo = mid; else hi = mid; }
      return Math.abs(px[lo] - x) <= Math.abs(px[hi] - x) ? lo : hi;
    }
    function at(clientX) {
      if (!box || !box.width) return;
      var i = nearest((clientX - box.left) * geo.W / box.width);
      if (i !== sel || !marked) { sel = i; marked = true; show(); }
    }
    function down(e) { box = svg.getBoundingClientRect(); at(e.clientX); try { svg.setPointerCapture(e.pointerId); } catch (x) {} }
    function move(e) {
      if (e.pointerType === 'mouse' && !box) box = svg.getBoundingClientRect();
      if (!box) return;
      pending = e.clientX;
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (!dead && svg && pending !== null) at(pending); });
    }
    function up(e) { if (e.pointerType !== 'mouse') box = null; }

    function click(e) {
      var b = e.target.closest ? e.target.closest('.cc-ranges button') : null;
      if (!b) return;
      range = b.getAttribute('data-r'); sel = -1; marked = false; render();
    }
    el.addEventListener('click', click);
    function leave() { box = null; }
    el.addEventListener('pointerleave', leave);

    var ro = null, onWin = null;
    function resized() { if (dead) return; var w = Math.max(240, Math.round(el.clientWidth || 0)); if (el.clientWidth && w !== width) render(); }
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resized); ro.observe(el); }
    else { onWin = resized; window.addEventListener('resize', onWin); }

    var api = {
      update: function (n) { setOpts(n); render(); return api; },
      destroy: function () {
        dead = true; if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect(); if (onWin) window.removeEventListener('resize', onWin);
        el.removeEventListener('click', click); el.removeEventListener('pointerleave', leave);
        el.innerHTML = ''; el.classList.remove('cc'); if (el.__cutChart === api) el.__cutChart = null;
      }
    };
    el.__cutChart = api;
    setOpts(options); render();
    return api;
  }

  /* helper: rolling average over the previous `days` days, one value per reading */
  function rolling(points, days) {
    var p = clean(points), span = (days || 7) * DAY;
    return p.map(function (a, i) {
      var s = 0, c = 0;
      for (var j = i; j >= 0 && a.x - p[j].x < span; j--) { s += p[j].v; c++; }
      return { t: a.t, v: s / c };
    });
  }

  window.CutChart = { line: line, rolling: rolling };
})();
