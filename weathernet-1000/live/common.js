/* Live views (#13): panels that show live data from free APIs, no key, no account.

   Each view (live/rad.js, air.js, aur.js, orb.js, sei.js) registers itself here with:
     load(place)  fetches its data; a Promise. Runs when the view is shown, or is next to the screen on the roller
                  (warm: it rolls in drawn), and the data is older than `every` or the place changed. Views further
                  round the roller cost no requests.
     draw()       paints the panel from the data it has. Runs after a load and when the theme changes.
     start/stop   optional: animation while the channel is on screen (stopped while hidden).
   States: AWAITING POSITION (no place yet), ACQUIRING SIGNAL (first load), NO SIGNAL · RETRY (a failed first
   load, tried again after a minute), and old data stays up with its age when a later load fails.
   Everything draws in the theme's colours (CSS variables), on canvases at the stage's own 1920x1080 pixels. */
'use strict';
var live = (function () {
  var views = {};
  var RETRY_MS = 60000;

  function register(id, v) {
    v.id = id; v.loadedAt = 0; v.place = null; v.shown = false; v.busy = false; v.failed = false;
    views[id] = v;
  }
  function panel(id) { return layout.panel(id); }
  function part(id, cls) { var p = panel(id); return p ? p.querySelector('.' + cls) : null; }

  function colors() {
    var css = getComputedStyle(document.documentElement);
    function v(n) { return css.getPropertyValue('--' + n).trim(); }
    return { bg: v('bg'), ink: v('ink'), mid: v('mid'), dim: v('dim'), hot: v('hot'), lit: v('lit'), lit2: v('lit2'),
      label: v('label'), soft: v('soft'), inkRgb: v('ink-rgb'), litRgb: v('lit-rgb'), hotRgb: v('hot-rgb'),
      font: v('font'), blur: v('canvas-glow') === '0' ? 0 : 1 }; // blur: 0 in steady themes, no glow
  }

  // A canvas in the view's main area (made once), w x h stage pixels.
  function canvas(id, w, h, cls) {
    var box = part(id, 'lv-main'), c = box.querySelector('canvas.' + (cls || 'lv-cv'));
    if (!c) {
      c = document.createElement('canvas');
      c.className = cls || 'lv-cv';
      box.appendChild(c);
    }
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    return c.getContext('2d');
  }
  // The view's drawing area in stage pixels: the panel less its padding, header and footer (style.css .lv).
  function area(id) { var p = panel(id); return { w: parseInt(p.style.width, 10) - 80, h: parseInt(p.style.height, 10) - 136 }; }
  function side(id, html) { var s = part(id, 'lv-side'); if (s) s.innerHTML = html; }
  function msg(id, text, kind) {
    var m = part(id, 'lv-msg');
    if (!m) return;
    m.textContent = text || '';
    m.className = 'lv-msg' + (text ? ' on' : '') + (kind ? ' ' + kind : '');
  }
  function setAge(v) {
    var a = part(v.id, 'lv-age');
    if (!a || !v.loadedAt) return;
    var min = Math.floor((Date.now() - v.loadedAt) / 60000);
    a.textContent = (v.failed ? 'NO SIGNAL · LAST DATA ' : 'UPDATED ') + clock(v.loadedAt) + (min >= 1 ? ' · ' + min + ' MIN AGO' : '');
    a.classList.toggle('stale', v.failed);
  }

  function samePlace(a, b) { return a && b && a.lat === b.lat && a.lon === b.lon; }
  function fetchNow(v) {
    if (v.busy) return;
    var p = state.place;
    if (!p) { msg(v.id, 'AWAITING POSITION', 'wait'); setTimeout(function () { if (v.shown) fetchNow(v); }, 2000); return; }
    if (!v.loadedAt || !samePlace(v.place, p)) msg(v.id, 'ACQUIRING SIGNAL', 'wait');
    v.busy = true;
    v.load(p).then(function () {
      v.busy = false; v.failed = false; v.loadedAt = Date.now(); v.place = p; v.retryAt = 0;
      msg(v.id, '');
      if (v.shown) v.draw();
      setAge(v);
    }, function (e) {
      v.busy = false; v.failed = true; v.retryAt = Date.now() + RETRY_MS;
      log(v.id + ' NO SIGNAL: ' + String(e && e.message || e).toUpperCase().slice(0, 40), true);
      if (!v.loadedAt || !samePlace(v.place, p)) msg(v.id, 'NO SIGNAL · RETRY IN 1 MIN', 'fail');
      setAge(v);
    });
  }
  function due(v) {
    if (v.busy) return false;
    if (v.retryAt) return Date.now() >= v.retryAt; // after a failure: once a minute, not every tick
    if (!samePlace(v.place, state.place)) return true;
    return Date.now() - v.loadedAt > v.every;
  }

  // Draw again for the panel's size now (a view expanded or shrunk, channels.js). A view whose data depends on its
  // size (RAD's tiles) says so with fits(); it then loads again for the new size.
  function redraw(v) {
    if (!v.loadedAt) return;
    if (v.fits && !v.fits()) { v.loadedAt = 0; v.retryAt = 0; fetchNow(v); return; }
    try { v.draw(); } catch (e) { log(v.id + ' DRAW FAULT', true); }
  }
  function refit(id) { var v = views[id]; if (v && v.shown) redraw(v); }
  function show(id) {
    var v = views[id];
    if (!v) return;
    v.shown = true;
    redraw(v);
    if (due(v)) fetchNow(v);
    if (v.start) v.start();
    setAge(v);
  }
  // Load a view's data before it rolls in (channels.js warms the views next to the screen), so it arrives drawn.
  function warm(id) { var v = views[id]; if (v && !v.shown && due(v)) fetchNow(v); }
  function hide(id) {
    var v = views[id];
    if (!v) return;
    v.shown = false;
    if (v.stop) v.stop();
  }
  setInterval(function () {
    Object.keys(views).forEach(function (id) {
      var v = views[id];
      if (!v.shown) return;
      if (due(v)) fetchNow(v);
      setAge(v);
    });
  }, 10000);
  // A theme change repaints what's on screen in the new colours.
  new MutationObserver(function () {
    Object.keys(views).forEach(function (id) { var v = views[id]; if (v.shown && v.loadedAt) v.draw(); });
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  /* ---------- time, distance, words ---------- */
  function offset() { return state.data ? state.data.utc_offset_seconds * 1000 : -new Date().getTimezoneOffset() * 60000; }
  function clock(ms) { var d = new Date(ms + offset()); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
  function dayClock(ms) {
    var d = new Date(ms + offset()), today = new Date(Date.now() + offset());
    return (d.getUTCDate() === today.getUTCDate() ? '' : WD[d.getUTCDay()] + ' ') + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
  }
  var RAD = Math.PI / 180;
  function km(lat1, lon1, lat2, lon2) {
    var a = Math.sin((lat2 - lat1) * RAD / 2), b = Math.sin((lon2 - lon1) * RAD / 2);
    return 2 * 6371 * Math.asin(Math.sqrt(a * a + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * b * b));
  }
  function bearing(lat1, lon1, lat2, lon2) {
    var y = Math.sin((lon2 - lon1) * RAD) * Math.cos(lat2 * RAD);
    var x = Math.cos(lat1 * RAD) * Math.sin(lat2 * RAD) - Math.sin(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos((lon2 - lon1) * RAD);
    return (Math.atan2(y, x) / RAD + 360) % 360;
  }
  function num(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- the world: land dots and coastlines ---------- */
  var mask = null;
  function landAt(lat, lon) {
    if (!mask) {
      var s = atob(LAND_MASK);
      mask = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) mask[i] = s.charCodeAt(i);
    }
    var r = Math.min(179, Math.max(0, Math.floor(90 - lat))), c = ((Math.floor(lon + 180) % 360) + 360) % 360, k = r * 360 + c;
    return (mask[k >> 3] & (128 >> (k & 7))) !== 0;
  }
  // An equirectangular world of dots in the box x, y, w, h, from latitude top to bottom (default the whole globe,
  // then w = 2h). dotStyle(lat, lon, isLand) returns a colour or null. Returns the projection: (lat, lon) -> [x, y].
  function worldDots(ctx, x, y, w, h, step, dotStyle, top, bottom) {
    top = top == null ? 90 : top; bottom = bottom == null ? -90 : bottom;
    var size = Math.max(2, Math.round(step * 0.5));
    for (var py = step / 2; py < h; py += step) {
      var lat = top - py / h * (top - bottom);
      for (var px = step / 2; px < w; px += step) {
        var lon = px / w * 360 - 180, col = dotStyle(lat, lon, landAt(lat, lon));
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x + px - size / 2), Math.round(y + py - size / 2), size, size);
      }
    }
    return function (lat, lon) { return [x + (lon + 180) / 360 * w, y + (top - lat) / (top - bottom) * h]; };
  }
  // Coastlines through any projection; project(lat, lon) returns [x, y] or null to break the line.
  function coast(ctx, project, color, width, dash) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width || 1.5;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    LAND_RINGS.forEach(function (r) {
      var pen = false, last = null;
      for (var i = 0; i < r.length; i += 2) {
        var pt = project(r[i + 1] / 10, r[i] / 10);
        if (!pt || (last && Math.abs(pt[0] - last[0]) > 400)) { pen = false; last = pt; continue; }
        if (pen) ctx.lineTo(pt[0], pt[1]); else { ctx.moveTo(pt[0], pt[1]); pen = true; }
        last = pt;
      }
    });
    ctx.stroke();
    ctx.restore();
  }
  // Where the sun is overhead now: [lat, lon]. Good to a fraction of a degree.
  function subSolar(ms) {
    var n = (ms || Date.now()) / 86400000 + 2440587.5 - 2451545;
    var L = (280.46 + 0.9856474 * n) % 360, g = (357.528 + 0.9856003 * n) % 360 * RAD;
    var lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, eps = (23.439 - 0.0000004 * n) * RAD;
    var dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / RAD;
    var gmst = (280.46061837 + 360.98564736629 * n) % 360;
    var lon = ((ra - gmst + 540) % 360) - 180;
    return [dec / RAD, lon];
  }
  function sunAlt(lat, lon, ms) { // the sun's height over the horizon, degrees
    var s = subSolar(ms);
    return Math.asin(Math.sin(lat * RAD) * Math.sin(s[0] * RAD) + Math.cos(lat * RAD) * Math.cos(s[0] * RAD) * Math.cos((lon - s[1]) * RAD)) / RAD;
  }
  function isNight(lat, lon, sun) { // the sun below the horizon
    return Math.sin(lat * RAD) * Math.sin(sun[0] * RAD) + Math.cos(lat * RAD) * Math.cos(sun[0] * RAD) * Math.cos((lon - sun[1]) * RAD) < 0;
  }
  function rgba(rgb, a) { return 'rgba(' + rgb + ', ' + a + ')'; }

  // A dot bar: n cells, the first `on` lit. Used for levels in the side columns.
  function bar(frac, n, cls) {
    var on = Math.round(Math.max(0, Math.min(1, frac)) * n), out = '';
    for (var i = 0; i < n; i++) out += '<i' + (i < on ? ' class="' + (cls || 'on') + '"' : '') + '></i>';
    return '<span class="lv-bar">' + out + '</span>';
  }

  return {
    register: register, show: show, hide: hide, warm: warm, refit: refit, views: views, panel: panel, part: part,
    colors: colors, canvas: canvas, area: area, side: side, msg: msg,
    clock: clock, dayClock: dayClock, km: km, bearing: bearing, num: num, esc: esc, RAD: RAD,
    landAt: landAt, worldDots: worldDots, coast: coast, subSolar: subSolar, sunAlt: sunAlt, isNight: isNight, rgba: rgba, bar: bar
  };
})();
