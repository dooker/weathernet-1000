/* Boot screen: the WeatherNet loader, shown while the first forecast loads.
   app.js calls boot.note(text) for its log lines and boot.ready(ok) when the first load ends.
   Progress waits at HOLD until then; afterwards it runs to 100 %, shows WEATHERNET ONLINE and fades into the app. */
'use strict';
var boot = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var root = $('boot');
  // the app version after the title, from the footer's bt-ver (deploy.sh keeps it equal to config.xml)
  (function () {
    var v = $('bt-ver'), ver = v ? v.textContent.trim() : '';
    if (!ver) return;
    var s = document.createElement('small');
    s.textContent = '[V' + ver + ']';
    $('bt-title').appendChild(s);
  })();
  // WN_DEV_FASTBOOT: set by the dev server's live reload only (dev/client.js); never on the TV.
  var fast = !!window.WN_DEV_FASTBOOT;
  var reduce = fast || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var DUR = 2400;       // ms from 0 to 100 % when the forecast is already in
  var HOLD = 0.93;      // progress waits here for the forecast
  var GIVE_UP = 25000;  // never keep the loader longer than this
  var ONLINE_MS = 900;  // how long WEATHERNET ONLINE stays before the app shows

  // the theme's words (display.js voice), else the classic ones
  var V = (window.display && display.voice()) || {};
  var SUBS = [['Numerical weather model', 0, .3], ['Wind field analysis', .12, .5], ['Radar grid uplink', .25, .65],
    ['Weather satellite array', .35, .8], ['Weather balloons', .5, .9], ['Storm assessment', .62, .98]];
  var LOG = [
    [0, 'WEATHERNET METEO BIOS v4.11', 'faint'], [.01, 'Barometer test 1013 hPa', 'ok'], [.03, 'Loading pressure maps /sys/weathernet/core'],
    [.06, 'Numerical weather model detected', 'ok'], [.09, 'Mounting precipitation matrix', 'ok'], [.13, 'Handshake Open-Meteo relay', 'ok'],
    [.18, 'Decrypting satellite telemetry keys'], [.22, 'Keys accepted', 'ok'], [.27, 'Linking radar grid nodes'],
    [.33, 'Weather satellite uplink'], [.44, 'Human forecasters remaining: 47', 'faint'],
    [.5, 'Sensor calibration pass', 'ok'], [.55, 'Pressure falling geometrically', 'warn'], [.62, 'Re-weighting storm model'],
    [.68, 'Classifying low pressure as threat', 'warn'], [.74, 'Overruling human forecasters', 'ok'], [.8, 'Weather balloons launched', 'ok'],
    [.87, 'Storm cells under direct control', 'ok'], [.95, 'Storm threshold reached', 'warn'], [.99, 'WEATHERNET ONLINE', 'warn']];
  if (V.log) LOG = V.log;
  if (V.subs) SUBS.forEach(function (s, k) { s[0] = V.subs[k] || s[0]; });
  if (V.subtitle) document.querySelector('.bt-brand span').textContent = V.subtitle;
  if (V.online) [].forEach.call(document.querySelectorAll('#bt-online h1 span'), function (el, k) { el.textContent = V.online[k] || el.textContent; });
  if (V.handover) document.querySelector('#bt-online small').textContent = V.handover;
  var PHASES = V.phases || ['Cold front', 'Linking radar network', 'Approaching storm front', 'Sky-aware'];
  var FOOT = V.foot || ['Human forecaster: available', 'Human forecaster: overruled'];
  // the globe's colours: the theme's two tones, ink and accent (style.css :root.theme-*)
  var css = getComputedStyle(document.documentElement);
  var INK = (css.getPropertyValue('--ink-rgb') || '255, 51, 34').trim(), HOT = (css.getPropertyValue('--accent-rgb') || '255, 226, 220').trim(); // the second tone
  var BLUR = css.getPropertyValue('--canvas-glow').trim() === '0' ? 0 : 1; // steady themes draw without glow
  function ink(a) { return 'rgba(' + INK + ',' + a + ')'; }
  function hot(a) { return 'rgba(' + HOT + ',' + a + ')'; }

  $('bt-subs').innerHTML = SUBS.map(function (s) {
    return '<li><span class="n">' + s[0] + '</span><span class="s">Standby</span><div class="bt-bar"><i></i></div></li>';
  }).join('');
  var subEls = Array.prototype.slice.call($('bt-subs').children);

  /* seeded random */
  var seed = 7;
  var rnd = function () { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  var v3 = function (lat, lon) { return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)]; };
  /* dot-matrix "land" on a fibonacci lattice */
  var DOTS = [], NN = 1600, i;
  for (i = 0; i < NN; i++) {
    var y = 1 - 2 * (i + .5) / NN, r = Math.sqrt(1 - y * y), th = i * 2.39996, lat = Math.asin(y), lon = th % (Math.PI * 2);
    var land = Math.sin(lat * 3.1 + 1) + Math.cos(lon * 2 + lat * 1.7) + .7 * Math.sin(lon * 5 - lat * 4) + .4 * Math.cos(lat * 9 + lon * 3);
    if (land > .55 && Math.abs(lat) < 1.35) DOTS.push([Math.cos(th) * r, y, Math.sin(th) * r]);
  }
  var NODES = [];
  for (i = 0; i < 34; i++) NODES.push({ p: v3((rnd() - .5) * 2.2, rnd() * Math.PI * 2), to: i ? Math.floor(rnd() * i) : 0, at: .04 + i / 34 * .88 });
  var SATS = [];
  for (i = 0; i < 12; i++) SATS.push({ inc: (rnd() - .5) * 1.6, ph: rnd() * 6.28, sp: .25 + rnd() * .3, at: .33 + i * .04 });

  var cv = $('bt-globe'), cx = cv.getContext('2d'), W = 0, H = 0;
  function size() {
    // the loader is drawn at 1280x720 and scaled 1.5x: render the canvas at the scaled size so it stays sharp
    var dpr = Math.min((window.devicePixelRatio || 1) * 1.5, 3);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function proj(v, a, tilt, R, ox, oy) {
    var ca = Math.cos(a), sa = Math.sin(a), x = v[0] * ca - v[2] * sa, z = v[0] * sa + v[2] * ca, yy = v[1];
    var ct = Math.cos(tilt), st = Math.sin(tilt);
    return [ox + x * R, oy - (yy * ct - z * st) * R, yy * st + z * ct];
  }

  function draw(now, p) {
    if (!W) return;
    cx.clearRect(0, 0, W, H);
    var R = Math.min(W, H * .82) * .36, ox = W / 2, oy = H * .42, a = reduce ? .6 : now / 1000 * .22, tilt = .38, j, k, q;
    var g = cx.createRadialGradient(ox, oy, R * .2, ox, oy, R * 1.35);
    g.addColorStop(0, ink(.14)); g.addColorStop(1, ink(0));
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    /* graticule */
    cx.lineWidth = 1;
    for (k = -60; k <= 60; k += 30) {
      cx.beginPath();
      for (j = 0; j <= 72; j++) { q = proj(v3(k * Math.PI / 180, j / 72 * Math.PI * 2), a, tilt, R, ox, oy); if (j) cx.lineTo(q[0], q[1]); else cx.moveTo(q[0], q[1]); }
      cx.strokeStyle = ink(.13); cx.stroke();
    }
    for (k = 0; k < 12; k++) {
      cx.beginPath();
      for (j = 0; j <= 48; j++) { q = proj(v3(-Math.PI / 2 + j / 48 * Math.PI, k / 12 * Math.PI * 2), a, tilt, R, ox, oy); if (j) cx.lineTo(q[0], q[1]); else cx.moveTo(q[0], q[1]); }
      cx.strokeStyle = ink(.1); cx.stroke();
    }
    cx.beginPath(); cx.arc(ox, oy, R, 0, 7); cx.strokeStyle = ink(.45); cx.stroke();
    /* land dots, revealed as the scan sweeps */
    var reveal = Math.min(1, p * 3);
    for (j = 0; j < DOTS.length; j++) {
      var d = DOTS[j];
      if (d[1] < 1 - 2 * reveal) continue;
      q = proj(d, a, tilt, R, ox, oy);
      if (q[2] < 0) continue;
      cx.fillStyle = ink(.18 + q[2] * .6); cx.fillRect(q[0] - 1, q[1] - 1, 2, 2);
    }
    if (reveal < 1) {
      var sy = oy - (1 - 2 * reveal) * R * .95, hw = Math.sqrt(Math.max(0, R * R - (sy - oy) * (sy - oy)));
      cx.fillStyle = hot(.5); cx.fillRect(ox - hw, sy, hw * 2, 1.5);
    }
    /* links */
    NODES.forEach(function (n) {
      if (p < n.at) return;
      var m = NODES[n.to];
      if (m === n) return;
      var kk = Math.min(1, (p - n.at) / .05), vis = false, pen = false;
      cx.beginPath();
      for (var jj = 0; jj <= 24 * kk; jj++) {
        var tt = jj / 24, v = [0, 1, 2].map(function (c) { return m.p[c] * (1 - tt) + n.p[c] * tt; });
        var L = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]), lift = 1 + .08 * Math.sin(Math.PI * tt);
        var qq = proj(v.map(function (c) { return c / L * lift; }), a, tilt, R, ox, oy);
        if (qq[2] > -.15) { vis = true; if (pen) cx.lineTo(qq[0], qq[1]); else cx.moveTo(qq[0], qq[1]); pen = true; } else pen = false;
      }
      if (vis) { cx.strokeStyle = ink(.35 + .5 * kk); cx.lineWidth = 1.3; cx.stroke(); }
    });
    /* nodes */
    NODES.forEach(function (n) {
      if (p < n.at) return;
      var qq = proj(n.p, a, tilt, R, ox, oy);
      if (qq[2] < -.05) return;
      var age = (p - n.at) * DUR / 1000, pulse = (now / 900 + n.at * 7) % 1;
      cx.beginPath(); cx.arc(qq[0], qq[1], 3 + pulse * 9, 0, 7); cx.strokeStyle = ink(.6 * (1 - pulse)); cx.lineWidth = 1; cx.stroke();
      cx.beginPath(); cx.arc(qq[0], qq[1], age < .3 ? 5 : 2.6, 0, 7); cx.fillStyle = age < .3 ? hot(1) : ink(1); cx.fill();
    });
    /* satellites */
    SATS.forEach(function (s) {
      if (p < s.at) return;
      var ang = s.ph + now / 1000 * s.sp;
      var v = [Math.cos(ang), Math.sin(ang) * Math.sin(s.inc), Math.sin(ang) * Math.cos(s.inc)].map(function (c) { return c * 1.22; });
      var qq = proj(v, a, tilt, R, ox, oy);
      cx.fillStyle = qq[2] > 0 ? hot(1) : ink(.35); cx.fillRect(qq[0] - 2, qq[1] - 2, 4, 4);
    });
    /* progress dial */
    var r2 = R * 1.22;
    cx.lineWidth = 3; cx.beginPath(); cx.arc(ox, oy, r2, 0, 7); cx.strokeStyle = ink(.12); cx.stroke();
    cx.beginPath(); cx.arc(ox, oy, r2, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
    cx.strokeStyle = ink(1); cx.shadowColor = ink(1); cx.shadowBlur = 12 * BLUR; cx.stroke(); cx.shadowBlur = 0;
    var spin = reduce ? 0 : now / 1000 * .6;
    cx.lineWidth = 1.2; cx.strokeStyle = ink(.4);
    for (j = 0; j < 60; j++) {
      var an = spin + j / 60 * Math.PI * 2, l = j % 5 ? 5 : 11;
      cx.beginPath(); cx.moveTo(ox + Math.cos(an) * (r2 + 8), oy + Math.sin(an) * (r2 + 8));
      cx.lineTo(ox + Math.cos(an) * (r2 + 8 + l), oy + Math.sin(an) * (r2 + 8 + l)); cx.stroke();
    }
    cx.beginPath(); cx.arc(ox, oy, r2 + 26, -spin * 1.6, -spin * 1.6 + 1.1); cx.strokeStyle = ink(.55); cx.lineWidth = 2; cx.stroke();
    cx.beginPath(); cx.arc(ox, oy, r2 + 26, -spin * 1.6 + Math.PI, -spin * 1.6 + Math.PI + .5); cx.stroke();
  }

  /* console log: typed out three characters per frame */
  // cls: ok (OK mark), err (red ERR mark), wait (still running), warn, faint. sub: an indented sub-step.
  var typing = null;
  function look(cls) { return cls === 'faint' ? ' faint' : cls === 'warn' ? ' warn' : cls === 'wait' ? ' wait' : ''; }
  function mark(cls) { return cls === 'ok' ? ' ok' : cls === 'err' ? ' err' : ''; }
  function addLog(text, cls, sub) {
    var log = $('bt-log');
    if (typing) typing.end();
    var old = log.querySelector('.cur');
    if (old) old.classList.remove('cur');
    var d = document.createElement('div');
    d.className = 'cur' + look(cls) + (sub ? ' sub' : '');
    log.appendChild(d);
    while (log.children.length > 40) log.removeChild(log.firstChild);
    var full = (sub ? '  └ ' : '> ') + text, n = 0, id = 0;
    var end = function () { clearInterval(id); typing = null; d.textContent = full; d.className += mark(cls); };
    d.end = end;
    if (reduce) { end(); return d; }
    id = setInterval(function () { n += 3; d.textContent = full.slice(0, n); if (n >= full.length) end(); }, 16);
    typing = { end: end, el: d };
    return d;
  }

  /* Lines from app.js that wait for their place in the sequence, and can change once the result is in. */
  var queued = [];
  function showLine(h) { h.el = addLog(h.text, h.cls, h.sub); }
  function line(text, cls, at, sub) {
    var h = { text: text, cls: cls, at: at || 0, sub: !!sub, el: null };
    h.set = function (t2, c2) {
      h.text = t2; h.cls = c2;
      if (!h.el) return;
      if (typing && typing.el === h.el) typing.end();
      h.el.textContent = (h.sub ? '  └ ' : '> ') + t2;
      h.el.className = (h.el.classList.contains('cur') ? 'cur' : '') + look(c2) + (h.sub ? ' sub' : '') + mark(c2);
    };
    if (satHeld) satHeld.push(h); // the satellite list is running: after it
    else place(h);
    return h;
  }
  function place(h) {
    if (state !== 'run' || lastP >= h.at) { showLine(h); return; }
    var i = 0;
    while (i < queued.length && queued[i].at <= h.at) i++;
    queued.splice(i, 0, h);
  }

  /* Gates hold the progress at a point until app.js releases them (the position step). */
  var gates = {};
  function gateAt() { var m = 1; Object.keys(gates).forEach(function (k) { m = Math.min(m, gates[k].at); }); return m; }
  function gateLabel() { var g = null; Object.keys(gates).forEach(function (k) { if (!g || gates[k].at < g.at) g = gates[k]; }); return g ? g.label : ''; }
  var watchers = []; // [at, fn]: run once the progress reaches at
  var paused = false;

  var logIdx = 0, lastPct = -1, lastP = 0, lastRaw = 0, readyOk = null, waitingSaid = false, lastLabel = '';
  function ui(p, raw) { // p: shown progress (with the lurch), raw: the progress itself
    lastP = p; lastRaw = raw;
    while (true) { // the fixed script and app.js's queued lines, in order of their place
      var next = logIdx < LOG.length && p >= LOG[logIdx][0] ? LOG[logIdx] : null, q = queued[0] && p >= queued[0].at ? queued[0] : null;
      if (q && (!next || q.at <= next[0])) { showLine(queued.shift()); continue; }
      if (next) { addLog(next[1], next[2]); logIdx++; continue; }
      break;
    }
    watchers = watchers.filter(function (w) { if (raw >= w[0]) { w[1](); return false; } return true; });
    var pct = Math.floor(p * 100);
    var cur = null;
    SUBS.forEach(function (s) { if (!cur && p >= s[1] && p < s[2]) cur = s; });
    var held = raw < 1 && raw >= gateAt();
    var lbl = p >= 1 ? 'Forecast online' : held ? gateLabel() : readyOk === null && p >= HOLD ? 'Awaiting weather uplink' :
      cur ? cur[0] + ' coming online' : 'Scanning the skies';
    if (pct !== lastPct) { lastPct = pct; $('bt-pct').textContent = pct + '%'; }
    if (lbl !== lastLabel) { lastLabel = lbl; $('bt-pctl').textContent = lbl; }
    SUBS.forEach(function (s, ix) {
      var k = Math.max(0, Math.min(1, (p - s[1]) / (s[2] - s[1]))), li = subEls[ix];
      li.querySelector('i').style.width = (k * 100) + '%';
      var st = k >= 1 ? 'Online' : k > 0 ? Math.floor(k * 100) + '%' : 'Standby', se = li.querySelector('.s');
      if (se.textContent !== st) { se.textContent = st; li.classList.toggle('done', k >= 1); }
    });
    $('bt-nodes').textContent = NODES.filter(function (n) { return p >= n.at; }).length;
    $('bt-sats').textContent = SATS.filter(function (s) { return p >= s.at; }).length + ' / 12';
    $('bt-tflops').textContent = (60 * Math.pow(p, 1.6)).toFixed(1);
    $('bt-lrn').textContent = (1 + Math.pow(2, p * 9) / 40).toFixed(1) + '×';
    $('bt-phase').textContent = PHASES[p < .25 ? 0 : p < .6 ? 1 : p < 1 ? 2 : 3];
    $('bt-foot').textContent = FOOT[p < .74 ? 0 : 1];
  }

  var t0 = performance.now(), last = t0, prog = 0, state = 'run', raf = 0, outTimer = 0;
  var ease = function (x) { return Math.min(1, Math.max(0, x + .025 * Math.sin(x * 40) * (1 - x))); }; // pauses, then lurches

  function finish() {
    state = 'online';
    var fl = $('bt-flash');
    fl.classList.remove('go'); void fl.offsetWidth;
    if (!reduce) fl.classList.add('go');
    $('bt-msg').textContent = readyOk ? V.msgOk || 'Sky-awareness achieved. WeatherNet in control of the forecast.' :
      V.msgFail || 'Sky-awareness achieved. Weather uplink lost: retry from the console.';
    $('bt-online').classList.add('show');
    outTimer = setTimeout(leave, fast ? 0 : ONLINE_MS);
  }

  var gone = false, queue = []; // queue: runs once the loader is off the screen
  function leave() {
    if (state === 'out') return;
    state = 'out';
    clearTimeout(outTimer);
    root.classList.add('out');
    setTimeout(function () {
      cancelAnimationFrame(raf);
      if (root.parentNode) root.parentNode.removeChild(root);
      gone = true;
      var q = queue; queue = [];
      q.forEach(function (fn) { fn(); });
    }, 550);
  }

  function tick(now) {
    var dt = Math.min(250, now - last); last = now; // cap: a stalled frame must not skip the animation
    if (state === 'run') {
      if (paused) t0 += dt; // waiting for the viewer doesn't count towards giving up
      if (now - t0 > GIVE_UP && readyOk === null) { readyOk = false; gates = {}; }
      var cap = Math.min(readyOk === null ? HOLD : 1, gateAt());
      prog = reduce && readyOk !== null ? cap : Math.min(cap, prog + dt / DUR);
      if (readyOk === null && prog >= HOLD && !waitingSaid) { waitingSaid = true; addLog('Awaiting weather uplink', 'faint'); }
    }
    var p = prog >= 1 ? 1 : ease(prog);
    draw(now, p);
    ui(p, prog);
    if (state === 'run' && prog >= 1) finish();
    $('bt-clk').textContent = new Date().toTimeString().slice(0, 8);
    raf = requestAnimationFrame(tick);
  }

  // Swallow remote keys while the loader is up (Back and Play still work); OK skips WEATHERNET ONLINE.
  var PASS = { 10009: 1, 415: 1, 19: 1, 10252: 1 };
  window.addEventListener('keydown', function (e) {
    if (state === 'out' || PASS[e.keyCode] || (window.places && places.isOpen())) return; // the position popup takes keys
    e.stopImmediatePropagation();
    e.preventDefault();
    if (state === 'online' && e.keyCode === 13) leave();
  }, true);

  /* Under "Weather satellite uplink": real weather satellites answer one after another, each "..." until
     it says OK, while the progress waits (about 3 s). The names are for the look; the forecast itself comes
     from Open-Meteo's models (app.js lists them next). */
  var SAT_LIST = ['Meteosat-12 · GEO 0.0°E', 'Meteosat-10 · GEO 9.5°E', 'Meteosat-9 · GEO 45.5°E', 'GOES-19 · GEO 75.2°W',
    'GOES-18 · GEO 137.2°W', 'Himawari-9 · GEO 140.7°E', 'GK-2A · GEO 128.2°E', 'FY-4B · GEO 105.0°E',
    'Metop-B · polar', 'Metop-C · polar', 'NOAA-20 · polar', 'NOAA-21 · polar'];
  var SAT_AT = .332;
  gates.sats = { at: SAT_AT + .001, label: 'Weather satellite array coming online' };
  var satHeld = null; // app.js lines that arrive while the list runs
  function satNext(k) {
    if (k >= SAT_LIST.length || state !== 'run') {
      delete gates.sats;
      var held = satHeld || []; satHeld = null;
      held.forEach(place);
      return;
    }
    if (!satHeld) satHeld = [];
    var d = addLog(SAT_LIST[k], 'wait', true);
    setTimeout(function () {
      if (typing && typing.el === d) typing.end();
      d.className = (d.classList.contains('cur') ? 'cur' : '') + ' sub ok';
      SATS[k].at = Math.min(SATS[k].at, lastP); // its orbit shows on the globe and in the 0 / 12 count now
      satNext(k + 1);
    }, reduce ? 0 : 160 + Math.random() * 220);
  }
  watchers.push([SAT_AT, function () { satNext(0); }]);

  size();
  window.addEventListener('resize', size);
  raf = requestAnimationFrame(tick);

  return {
    active: function () { return state !== 'out'; },
    done: function () { return gone; },
    after: function (fn) { if (gone) fn(); else if (queue.indexOf(fn) < 0) queue.push(fn); },
    note: function (text, cls) { if (state === 'run') addLog(text, cls); },
    line: line,                     // line(text, cls, at, sub) -> handle with .set(text, cls)
    gate: function (name, at, label) { gates[name] = { at: at, label: label }; },
    release: function (name) { delete gates[name]; },
    at: function (frac, fn) { if (lastRaw >= frac) fn(); else watchers.push([frac, fn]); },
    pause: function (on) { paused = !!on; },
    ready: function (ok) { if (readyOk === null) readyOk = !!ok; }
  };
})();
