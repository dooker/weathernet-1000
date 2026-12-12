/* W-06 ORB · Orbital tracking, the ISS (#13 proof of concept). Data: wheretheiss.at (where it is now, every 10 s
   while on screen) and CelesTrak (its orbit, kept for 6 hours: CelesTrak asks for no more than that), no key.

   Left: the world as dots, day and night, the ISS with the last 45 and the next 90 minutes of its ground track,
   the place, and the ring around it inside which the ISS is more than 10 degrees over the horizon.
   Right: where it is, how high and fast, in sunlight or in the Earth's shadow, and the next passes over the place:
   start time, highest point, from and to, and VISIBLE when it is lit while the place is dark (seen with the eye).

   The track and passes come from a small orbit model in this file: Kepler's orbit from CelesTrak's elements
   with the Earth's flattening turning the orbit (J2), and Greenwich time turning the Earth. It isn't SGP4: it
   drifts along the track, so each load pins it to wheretheiss.at's position (MODEL Δ: how far off it was after
   that). Good to a minute or so on pass times within a day: enough for "look up at 17:42". */
'use strict';
(function () {
  var NOW_URL = 'https://api.wheretheiss.at/v1/satellites/25544';
  var OMM_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=json';
  var OMM_KEY = 'wn_iss_omm', OMM_MS = 6 * 3600000;
  var MU = 398600.4418, RE = 6378.137, J2 = 1.08262668e-3, R = Math.PI / 180, TWO_PI = Math.PI * 2;
  var v = { every: 30 * 60000, el: null, now: null, passes: [], err: null, poll: 0, map: null };

  /* ---------- the orbit model ---------- */
  function elements(o) {
    return { t0: Date.parse(o.EPOCH + 'Z'), n: o.MEAN_MOTION, ndot: o.MEAN_MOTION_DOT || 0, e: o.ECCENTRICITY,
      i: o.INCLINATION * R, raan: o.RA_OF_ASC_NODE * R, w: o.ARG_OF_PERICENTER * R, M: o.MEAN_ANOMALY * R, dM: 0 };
  }
  function gmst(ms) { return ((280.46061837 + 360.98564736629 * (ms / 86400000 + 2440587.5 - 2451545)) % 360) * R; }
  function eci(el, ms) {
    var dd = (ms - el.t0) / 86400000, n = el.n * TWO_PI / 86400, a = Math.pow(MU / (n * n), 1 / 3), e = el.e;
    var p = a * (1 - e * e), k = 1.5 * J2 * (RE / p) * (RE / p) * n, dt = dd * 86400, si = Math.sin(el.i);
    var raan = el.raan - k * Math.cos(el.i) * dt, w = el.w + k * (2 - 2.5 * si * si) * dt;
    var M = el.M + TWO_PI * (el.n * dd + el.ndot * dd * dd) + el.dM, E = M;
    for (var j = 0; j < 6; j++) E = M + e * Math.sin(E);
    var nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
    var r = a * (1 - e * Math.cos(E)), u = w + nu, cO = Math.cos(raan), sO = Math.sin(raan), cu = Math.cos(u), su = Math.sin(u), ci = Math.cos(el.i);
    return [r * (cO * cu - sO * su * ci), r * (sO * cu + cO * su * ci), r * su * si];
  }
  function ecef(el, ms) {
    var x = eci(el, ms), g = gmst(ms), c = Math.cos(g), s = Math.sin(g);
    return [x[0] * c + x[1] * s, -x[0] * s + x[1] * c, x[2]];
  }
  function sub(el, ms) { // [lat, lon] under the ISS
    var x = ecef(el, ms);
    return [Math.atan2(x[2], Math.sqrt(x[0] * x[0] + x[1] * x[1])) / R, Math.atan2(x[1], x[0]) / R];
  }
  function look(el, ms, p) { // [elevation, azimuth] from the place, degrees
    var x = ecef(el, ms), f = p.lat * R, l = p.lon * R, cf = Math.cos(f), sf = Math.sin(f), cl = Math.cos(l), sl = Math.sin(l);
    var rx = x[0] - RE * cf * cl, ry = x[1] - RE * cf * sl, rz = x[2] - RE * sf, rr = Math.sqrt(rx * rx + ry * ry + rz * rz);
    var S = sf * cl * rx + sf * sl * ry - cf * rz, E = -sl * rx + cl * ry, Z = cf * cl * rx + cf * sl * ry + sf * rz;
    return [Math.asin(Z / rr) / R, (Math.atan2(E, -S) / R + 360) % 360];
  }
  function sunlit(el, ms) { // outside the Earth's shadow (a cylinder)
    var x = eci(el, ms), n = ms / 86400000 + 2440587.5 - 2451545;
    var L = (280.46 + 0.9856474 * n) * R, g = (357.528 + 0.9856003 * n) * R, lam = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, eps = 23.439 * R;
    var s = [Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)];
    var d = x[0] * s[0] + x[1] * s[1] + x[2] * s[2];
    if (d > 0) return true;
    var px = x[0] - d * s[0], py = x[1] - d * s[1], pz = x[2] - d * s[2];
    return Math.sqrt(px * px + py * py + pz * pz) > RE;
  }
  // Pin the model to a known position: the mean anomaly offset that puts it closest.
  function pin(el, fix) {
    var t = fix.timestamp * 1000, best = { d: 1e9, dM: 0 };
    function tryAt(dM) {
      el.dM = dM;
      var s = sub(el, t), d = live.km(s[0], s[1], fix.latitude, fix.longitude);
      if (d < best.d) best = { d: d, dM: dM };
    }
    for (var a = -6; a <= 6; a += 0.1) tryAt(a * R);
    var c = best.dM;
    for (var b = -0.1; b <= 0.1; b += 0.002) tryAt(c + b * R);
    el.dM = best.dM;
    return best.d;
  }
  function findPasses(el, p) {
    var out = [], cur = null, t0 = Date.now();
    for (var t = t0; t < t0 + 86400000 && out.length < 4; t += 20000) {
      var lk = look(el, t, p);
      if (lk[0] >= 10) {
        if (!cur) cur = { start: t, az0: lk[1], max: 0, visible: false };
        if (lk[0] > cur.max) { cur.max = lk[0]; cur.top = t; }
        if (!cur.visible && live.sunAlt(p.lat, p.lon, t) < -6 && sunlit(el, t)) cur.visible = true;
        cur.az1 = lk[1];
      } else if (cur) { out.push(cur); cur = null; }
    }
    return out;
  }

  /* ---------- data ---------- */
  function omm() {
    try {
      var c = JSON.parse(localStorage.getItem(OMM_KEY) || 'null');
      if (c && Date.now() - c.at < OMM_MS) return Promise.resolve(c.data);
    } catch (e) { /* fetch it */ }
    return getJSON(OMM_URL, 12000).then(function (d) {
      var o = d && d[0];
      if (!o || !o.MEAN_MOTION) throw new Error('no orbit');
      try { localStorage.setItem(OMM_KEY, JSON.stringify({ at: Date.now(), data: o })); } catch (e) { /* full */ }
      return o;
    });
  }
  // Either source alone is enough: without wheretheiss.at the model runs unpinned (it answers slowly at times);
  // without CelesTrak there is no track or passes, only where the ISS is.
  v.load = function (p) {
    return Promise.all([
      omm().catch(function () { return null; }),
      getJSON(NOW_URL, 15000).catch(function () { return null; })
    ]).then(function (r) {
      if (!r[0] && !r[1]) throw new Error('no orbit, no position');
      var el = r[0] ? elements(r[0]) : null;
      v.err = el && r[1] ? pin(el, r[1]) : null;
      v.el = el; v.now = r[1] || v.now; v.passes = el ? findPasses(el, p) : [];
    });
  };
  function poll() {
    getJSON(NOW_URL, 8000).then(function (d) { v.now = d; if (v.shown) overlay(); }, function () { /* the model carries on */ });
  }
  v.start = function () { clearInterval(v.poll); v.poll = setInterval(poll, 10000); };
  v.stop = function () { clearInterval(v.poll); };

  /* ---------- drawing ---------- */
  // half: the map (2:1) with the numbers beside it; full (▲): the map across the panel, the numbers under it
  function dims() {
    var a = live.area('ORB');
    if (a.h > 600) { var h = Math.min(Math.floor(a.w / 2), a.h - 170); return { w: h * 2, h: h, full: true }; }
    return { w: a.h * 2, h: a.h, full: false };
  }
  v.draw = function () {
    var c = live.colors(), d0 = dims(), h = d0.h, w = d0.w, sun = live.subSolar();
    v.full = d0.full;
    var main = live.part('ORB', 'lv-main');
    main.style.width = w + 'px'; main.style.height = h + 'px';
    var ctx = live.canvas('ORB', w, h);
    ctx.clearRect(0, 0, w, h);
    v.map = live.worldDots(ctx, 0, 0, w, h, 6, function (lat, lon, land) {
      var night = live.isNight(lat, lon, sun);
      return land ? (night ? live.rgba(c.inkRgb, 0.28) : live.rgba(c.inkRgb, 0.62)) : (night ? null : live.rgba(c.inkRgb, 0.07));
    });
    var p = state.place, at = v.map(p.lat, p.lon);
    ctx.strokeStyle = live.rgba(c.litRgb, 0.5); ctx.setLineDash([2, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); // the 10-degree ring, about 1,400 km
    for (var b = 0; b <= 360; b += 5) {
      var d = 1400 / 6371, f = p.lat * R, br = b * R;
      var la = Math.asin(Math.sin(f) * Math.cos(d) + Math.cos(f) * Math.sin(d) * Math.cos(br));
      var lo = p.lon * R + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(f), Math.cos(d) - Math.sin(f) * Math.sin(la));
      var pt = v.map(la / R, ((lo / R + 540) % 360) - 180);
      if (b) ctx.lineTo(pt[0], pt[1]); else ctx.moveTo(pt[0], pt[1]);
    }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = c.lit; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(at[0], at[1], 5, 0, TWO_PI); ctx.stroke();
    overlay();
  };

  function compass8(az) { return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8]; }
  function overlay() {
    if (!v.map || (!v.el && !v.now)) return;
    var c = live.colors(), d0 = dims(), h = d0.h, w = d0.w, now = Date.now();
    var ctx = live.canvas('ORB', w, h, 'lv-over');
    ctx.clearRect(0, 0, w, h);
    for (var t = now - 45 * 60000; v.el && t <= now + 90 * 60000; t += 30000) { // the ground track
      var s = sub(v.el, t), pt = v.map(s[0], s[1]);
      ctx.fillStyle = t < now ? live.rgba(c.litRgb, 0.3) : c.lit;
      ctx.fillRect(pt[0] - 1.5, pt[1] - 1.5, 3, 3);
    }
    var fix = v.now && (!v.el || now - v.now.timestamp * 1000 < 30000) ? [v.now.latitude, v.now.longitude] : sub(v.el, now);
    var at = v.map(fix[0], fix[1]);
    ctx.fillStyle = c.hot; ctx.shadowColor = c.hot; ctx.shadowBlur = 12;
    ctx.fillRect(at[0] - 5, at[1] - 5, 10, 10);
    ctx.shadowBlur = 0; ctx.strokeStyle = c.hot; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(at[0], at[1], 12, 0, TWO_PI); ctx.stroke();
    ctx.font = '14px ' + c.font; ctx.fillStyle = c.hot;
    ctx.fillText('ISS', at[0] + 16, at[1] - 10);
    sideInfo(fix);
  }

  function sideInfo(fix) {
    var n = v.now || {}, p = state.place, lit = n.visibility ? n.visibility === 'daylight' : v.el ? sunlit(v.el, Date.now()) : null;
    var dist = live.km(p.lat, p.lon, fix[0], fix[1]);
    var lat = Math.abs(fix[0]).toFixed(1) + (fix[0] >= 0 ? 'N' : 'S'), lon = Math.abs(fix[1]).toFixed(1) + (fix[1] >= 0 ? 'E' : 'W');
    var list = !v.el ? '<div><span>NO ORBIT DATA · PASSES UNKNOWN</span></div>' : v.passes.length ? v.passes.slice(0, 3).map(function (ps) {
      return '<div' + (ps.visible ? ' class="new"' : '') + '><b>' + live.dayClock(ps.start) + '</b><span>MAX ' + Math.round(ps.max) + '° · ' +
        compass8(ps.az0) + ' → ' + compass8(ps.az1) + (ps.visible ? ' · VISIBLE' : '') + '</span></div>';
    }).join('') : '<div><span>NO PASS OVER 10° IN 24 H</span></div>';
    var a = '<div class="lv-row"><span class="k">POSITION</span><span class="v hot">' + lat + ' ' + lon + '</span></div>' +
      '<div class="lv-row"><span class="k">ALTITUDE</span><span class="v">' + (n.altitude ? Math.round(n.altitude) + ' KM' : '—') +
        (n.velocity ? ' · ' + live.num(n.velocity) + ' KM/H' : '') + '</span></div>' +
      '<div class="lv-row"><span class="k">STATUS</span><span class="v">' + (lit == null ? '—' : lit ? 'IN SUNLIGHT' : "IN EARTH'S SHADOW") + '</span></div>' +
      '<div class="lv-row"><span class="k">FROM YOU</span><span class="v">' + live.num(dist) + ' KM</span></div>';
    var b = '<div class="lv-head">NEXT PASSES OVER ' + live.esc((p.name || '').toUpperCase()) + '</div>' +
      '<div class="lv-list">' + list + '</div>' +
      '<div class="lv-row"><span class="k">MODEL Δ</span><span class="v">' + (!v.el ? '—' : v.err == null ? 'UNPINNED · NO LIVE FIX' : Math.round(v.err) + ' KM AFTER PINNING') + '</span></div>';
    live.side('ORB', v.full ? '<div class="lv-cols"><div>' + a + '</div><div>' + b + '</div></div>' : a + b);
  }

  live.register('ORB', v);
})();
