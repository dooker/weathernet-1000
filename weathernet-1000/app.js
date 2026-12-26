/* WeatherNet 1000: weather console for the TV. Open-Meteo forecast (no API key), red CRT console UI. */
'use strict';

// Position: a saved place (places.js), else an estimate from the TV's internet address, else the viewer
// picks one in the position popup. The loader shows each step (POS_AT) and holds at POS_GATE until it's known.
var POS_AT = 0.1, POS_GATE = 0.14;
var REFRESH_MS = 15 * 60 * 1000;

var state = { place: null, data: null, day: 0, updatedAt: null, loading: false, log: [] };
var $ = function (id) { return document.getElementById(id); };

/* ---------- fit the 1920x1080 stage to the window (browser preview) ---------- */
// The TV's on-screen keyboard makes the window shorter while a text field has focus. Keep the full
// size then: the keyboard covers the bottom of the screen instead of the whole app shrinking.
var fitW = 0, fitH = 0;
function fit() {
  var a = document.activeElement, typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
  if (crt || (typing && window.innerWidth === fitW && window.innerHeight < fitH)) return;
  fitW = window.innerWidth; fitH = window.innerHeight;
  var s = Math.min(fitW / 1920, fitH / 1080);
  var st = $('stage');
  st.style.transform = 'scale(' + s + ')';
  st.style.left = (fitW - 1920 * s) / 2 + 'px';
  st.style.top = (fitH - 1080 * s) / 2 + 'px';
}
window.addEventListener('resize', fit);
fit();

/* ---------- weather codes ---------- */
var CODES = {
  0: ['Clear', 'clear'], 1: ['Mainly clear', 'clear'], 2: ['Partly cloudy', 'partly'], 3: ['Overcast', 'cloudy'],
  45: ['Fog', 'fog'], 48: ['Freezing fog', 'fog'],
  51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Heavy drizzle', 'drizzle'],
  56: ['Freezing drizzle', 'drizzle'], 57: ['Freezing drizzle', 'drizzle'],
  61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
  71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
  80: ['Rain showers', 'rain'], 81: ['Rain showers', 'rain'], 82: ['Violent showers', 'rain'],
  85: ['Snow showers', 'snow'], 86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm + hail', 'storm'], 99: ['Thunderstorm + hail', 'storm']
};
function describe(code) { return CODES[code] || ['Unknown', 'cloudy']; }

/* ---------- dot-matrix icons (13 x 11 grid) ---------- */
// Each kind is a list of frames, swapped in place like 90s LCD and teletext weather (#18): no smooth
// motion, about 2 frames a second. The first frame is the still picture (less motion asked).
var CLOUD_TOP = ['....xxx......', '..xxxxxx.....', '.xxxxxxxxx...', 'xxxxxxxxxxxx.', 'xxxxxxxxxxxxx', '.xxxxxxxxxxx.'];
var DOTS = '.............';
var GRIDS = {
  clear: [ // the rays: long, then short
    ['......x......', '..x...x...x..', '...x.....x...', '.....xxx.....', '....xxxxx....', 'xx.xxxxxxx.xx',
     '....xxxxx....', '.....xxx.....', '...x.....x...', '..x...x...x..', '......x......'],
    [DOTS, '......x......', '...x.....x...', '.....xxx.....', '....xxxxx....', '.x.xxxxxxx.x.',
     '....xxxxx....', '.....xxx.....', '...x.....x...', '......x......', DOTS]],
  moon: [ // the stars blink in turns
    ['....xxxx.....', '..xxxx.......', '.xxxx........', '.xxx.........', 'xxxx.........', 'xxxx.........',
     'xxxx.........', '.xxxx......x.', '.xxxxx...xx..', '..xxxxxxxx...', '....xxxx.....'],
    ['....xxxx.....', '..xxxx.......', '.xxxx.....x..', '.xxx.........', 'xxxx.........', 'xxxx.........',
     'xxxx.........', '.xxxx........', '.xxxxx...xx..', '..xxxxxxxx...', '....xxxx.....']],
  partly: [ // the sun's rays, long and short; the cloud stays
    ['.x..x........', '..xxx........', 'xxxxxx.......', '..xxx.xxx....', '.x..xxxxxx...', '...xxxxxxxxx.',
     '..xxxxxxxxxxx', '..xxxxxxxxxxx', '...xxxxxxxxx.', DOTS, DOTS],
    ['....x........', '..xxx........', '.xxxxx.......', '..xxx.xxx....', '....xxxxxx...', '...xxxxxxxxx.',
     '..xxxxxxxxxxx', '..xxxxxxxxxxx', '...xxxxxxxxx.', DOTS, DOTS]],
  cloudy: [ // the top of the cloud drifts one dot and back
    [DOTS, DOTS, '.....xxx.....', '...xxxxxx....', '..xxxxxxxxx..', '.xxxxxxxxxxx.',
     'xxxxxxxxxxxxx', 'xxxxxxxxxxxxx', '.xxxxxxxxxxx.', DOTS, DOTS],
    [DOTS, DOTS, '......xxx....', '....xxxxxx...', '..xxxxxxxxxx.', '.xxxxxxxxxxx.',
     'xxxxxxxxxxxxx', 'xxxxxxxxxxxxx', '.xxxxxxxxxxx.', DOTS, DOTS]],
  fog: [ // the lines shift one dot, every other one the other way
    [DOTS, '.xxxxxxxxxxx.', DOTS, 'xxxxxxxxxxxx.', DOTS, '..xxxxxxxxx..', DOTS, '.xxxxxxxxxxxx', DOTS, '.xxxxxxxxxxx.', DOTS],
    [DOTS, '..xxxxxxxxxxx', DOTS, '.xxxxxxxxxxxx', DOTS, '.xxxxxxxxx...', DOTS, 'xxxxxxxxxxxx.', DOTS, 'xxxxxxxxxxx..', DOTS]],
  drizzle: [ // the drops fall one row
    CLOUD_TOP.concat([DOTS, '...x.....x...', DOTS, '......x......', DOTS]),
    CLOUD_TOP.concat([DOTS, DOTS, '...x.....x...', DOTS, '......x......'])],
  rain: [
    CLOUD_TOP.concat([DOTS, '..x...x...x..', '.x...x...x...', DOTS, '...x...x...x.']),
    CLOUD_TOP.concat(['...x...x...x.', DOTS, '..x...x...x..', '.x...x...x...', DOTS])],
  snow: [ // the flakes fall one row and drift
    CLOUD_TOP.concat([DOTS, '.x..x..x..x..', DOTS, '...x..x..x..x', DOTS]),
    CLOUD_TOP.concat([DOTS, DOTS, '..x..x..x..x.', DOTS, 'x..x..x..x...'])],
  storm: (function () { // a double flash, then dark
    var bolt = CLOUD_TOP.concat(['......xx.....', '.....xx......', '....xxxx.....', '......xx.....', '.....xx......']);
    var dark = CLOUD_TOP.concat([DOTS, DOTS, DOTS, DOTS, DOTS]);
    return [bolt, dark, bolt, dark, dark, dark];
  })()
};
var FRAME_MS = { storm: 200 }; // the others: 600 ms a frame
// moving: swap the frames (W-01 and the 7-day card); otherwise the first frame only. style.css has @keyframes icon-2 and icon-6.
function icon(code, isDay, dimDots, moving) {
  var kind = describe(code)[1];
  if (kind === 'clear' && !isDay) kind = 'moon';
  var frames = GRIDS[kind] || GRIDS.cloudy, out = '';
  if (!moving) frames = frames.slice(0, 1);
  if (dimDots) for (var r = 0; r < 11; r++) for (var c = 0; c < 13; c++) out += dot(r, c, 'off');
  var n = frames.length, ms = FRAME_MS[kind] || 600;
  frames.forEach(function (g, k) {
    var lit = '';
    for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) if (g[r][c] === 'x') lit += dot(r, c, 'on');
    out += n === 1 ? lit : '<g class="icon-frame" style="animation: icon-' + n + ' ' + n * ms + 'ms step-end ' + (-((n - k) % n) * ms) +
      'ms infinite">' + lit + '</g>';
  });
  return '<svg viewBox="0 0 13 11" xmlns="http://www.w3.org/2000/svg">' + out + '</svg>';
}
function dot(r, c, cls) { return '<circle class="d-' + cls + '" cx="' + (c + 0.5) + '" cy="' + (r + 0.5) + '" r="0.36"/>'; } // colours: style.css, from the theme

/* ---------- data ---------- */
function getJSON(url, timeoutMs) {
  return new Promise(function (resolve, reject) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.timeout = timeoutMs || 10000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(e); }
      } else reject(new Error('HTTP ' + xhr.status));
    };
    xhr.onerror = function () { reject(new Error('network error')); };
    xhr.ontimeout = function () { reject(new Error('timeout')); };
    xhr.send();
  });
}

/* Loader: the forecast models behind Open-Meteo, with their latest run, read from Open-Meteo's own
   model status files. A model that doesn't answer gets "no signal"; the forecast doesn't depend on it. */
var MODELS = [['ecmwf_ifs025', 'ECMWF IFS'], ['ncep_gfs025', 'NOAA GFS'], ['meteofrance_arpege_europe', 'Meteo-France ARPEGE'],
  ['dmi_harmonie_arome_europe', 'DMI HARMONIE'], ['metno_nordic_pp', 'MET Norway Nordic']];
function modelLines() {
  var b = bootOn();
  if (!b) return;
  b.line('Syncing forecast models', '', .445);
  MODELS.forEach(function (m, k) {
    var h = b.line(m[1], 'wait', .452 + k * .009, true);
    getJSON('https://api.open-meteo.com/data/' + m[0] + '/static/meta.json', 6000).then(function (j) {
      var t = j && j.last_run_initialisation_time;
      if (!t) throw new Error('no run time');
      var d = new Date(t * 1000);
      h.set(m[1] + ' · run ' + pad(d.getUTCHours()) + 'Z', 'ok');
    }).catch(function () { h.set(m[1] + ' · no signal', 'err'); });
  });
}

function placeName(p) { return p.name + (p.approx ? ' [APPROX]' : ''); }
function placeShort(p) { return p.name + (p.area ? ', ' + p.area.split(', ')[0] : ''); } // fits one loader line
function bootOn() { return window.boot && boot.active() ? boot : null; }

// Resolves with a place, always: the popup waits for the viewer if nothing else works.
function locate() {
  var b = bootOn(), saved = places.current();
  if (saved) {
    if (b) b.line('Grid lock: ' + placeShort(saved), 'ok', POS_AT);
    return Promise.resolve(saved);
  }
  if (b) { b.gate('pos', POS_GATE, 'Acquiring grid lock'); b.line('Coordinate memory: empty', 'err', POS_AT); }
  return estimate(b, 'Triangulating via net uplink');
}

function estimate(b, what) {
  var sub = b && b.line(what, 'wait', POS_AT, true);
  return places.guess().then(function (p) {
    if (p) {
      if (sub) sub.set('Net fix: ' + p.name + ' [APPROX]', 'ok');
      if (b) b.release('pos');
      return p;
    }
    if (sub) sub.set('Triangulation failed', 'err');
    return askPlace(b);
  });
}

function askPlace(b) {
  if (b) { b.gate('pos', POS_GATE, 'Awaiting human operator'); b.line('Human operator input required', 'warn', POS_AT); }
  return new Promise(function (resolve) {
    function show() {
      places.open({
        alert: 'Grid lock failed · no net fix',
        required: true,
        onPick: function (p) {
          if (b) { b.pause(false); b.line('Operator lock: ' + placeShort(p), 'ok'); b.release('pos'); }
          resolve(p);
        },
        onBack: function () { if (b) b.pause(false); resolve(estimate(b, 'Re-triangulating')); }
      });
      if (b) b.pause(true);
    }
    // during the loader: let the ERR line show first
    if (b) b.at(POS_GATE, function () { setTimeout(show, 700); }); else show();
  });
}

// A place chosen in the popup (Settings › Position) or in Settings › Places.
function setPlace(p) {
  if (state.place && state.data && state.place.lat === p.lat && state.place.lon === p.lon) { // same spot: just relabel
    state.place = p; render(); log('POSITION ' + placeName(p).toUpperCase()); return;
  }
  state.place = p; state.data = null; state.updatedAt = null; state.day = 0;
  car.pinned = false; car.idx = 0;
  state.locatingUntil = Date.now() + 1000 + Math.random() * 1000; // LOCATING shows for a random 1 to 2 s
  showStatus(say('locating', 'LOCATING'), '', true); // the place name types in once the forecast is in (render)
  log('POSITION SET: ' + placeName(p).toUpperCase());
  load();
}

function forecast(p) {
  return getJSON('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,is_day' +
    '&hourly=temperature_2m,weather_code,precipitation_probability,is_day' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,wind_speed_10m_max,wind_direction_10m_dominant' +
    '&timezone=auto&forecast_days=7&wind_speed_unit=ms', 12000);
}

/* ---------- helpers ---------- */
// The theme's own words for a line (display.js voice), else the classic ones.
function say(key, classic) { var v = window.display ? display.voice()[key] : null; return v || classic; }
// After a theme change: the console's words follow at once.
function redraw() { if (state.data) render(); renderMusic(); }

function t(v) { var n = Math.round(v); return (n < 0 ? '−' + (-n) : String(n)); } // proper minus sign
function hhmm(iso) { return iso.slice(11, 16); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function compass(d) { return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8]; }
function locNow() {
  var off = state.data ? state.data.utc_offset_seconds : -new Date().getTimezoneOffset() * 60;
  return new Date(Date.now() + off * 1000); // read with getUTC*()
}
function stamp() { var n = locNow(); return pad(n.getUTCHours()) + ':' + pad(n.getUTCMinutes()); }
var WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
var MO = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
function dayLabel(dateStr) {
  var d = new Date(dateStr + 'T12:00:00Z');
  return WD[d.getUTCDay()] + ' ' + d.getUTCDate();
}

function log(msg, sideOnly) { // sideOnly: not mirrored to the loader
  state.log.push(stamp() + '  ' + msg);
  if (state.log.length > 14) state.log.shift();
  var box = $('log');
  box.innerHTML = '';
  state.log.forEach(function (l) { var d = document.createElement('div'); d.textContent = l; box.appendChild(d); });
  if (!sideOnly && window.boot && boot.active()) boot.line(msg, '', POS_AT); // after the position lines
}

/* ---------- render ---------- */
// wait: the text is something in progress ("LOCATING"), so dots build up after it instead of the block cursor.
var statusDots = 0;
function showStatus(text, hint, wait) {
  clearInterval(statusDots);
  var st = $('status'), el = $('status-text'), n = 0;
  st.classList.remove('hidden');
  st.classList.toggle('waiting', !!wait);
  el.textContent = text;
  $('status-hint').textContent = hint || '';
  if (!wait) return;
  el.innerHTML = '';
  el.appendChild(document.createTextNode(text));
  var dots = [0, 1, 2].map(function () { var i = document.createElement('i'); i.className = 'dot'; i.textContent = '.'; el.appendChild(i); return i; });
  statusDots = setInterval(function () { // the dots keep their place, so the centred text doesn't move
    n = (n + 1) % 4;
    dots.forEach(function (d, k) { d.style.visibility = k < n ? 'visible' : 'hidden'; });
  }, 400);
  dots.forEach(function (d) { d.style.visibility = 'hidden'; });
}
function hideStatus() { clearInterval(statusDots); $('status').classList.add('hidden'); }

function render() {
  var d = state.data, i = state.day, dl = d.daily, cur = d.current, p = state.place;
  hideStatus();
  typeIn($('place'), placeName(p)); // a new place types in (#15)

  var code = i === 0 ? cur.weather_code : dl.weather_code[i];
  var isDay = i === 0 ? cur.is_day === 1 : true;
  $('hero-icon').innerHTML = icon(code, isDay, true, true); // moves (#18), like the 7-day card's
  var temp = i === 0 ? cur.temperature_2m : dl.temperature_2m_max[i];
  $('hero-temp').innerHTML = t(temp) + '<span class="unit">°C</span>';

  var range = t(dl.temperature_2m_min[i]) + '° TO ' + t(dl.temperature_2m_max[i]) + '°';
  $('hero-line').textContent = (i === 0 ? '' : dayLabel(dl.time[i]) + ' · ') + describe(code)[0] + ' · ' + range;

  var stats = [];
  if (i === 0) {
    stats.push(['FEELS', t(cur.apparent_temperature) + '°']);
    stats.push(['WIND', cur.wind_speed_10m.toFixed(0) + ' M/S ' + compass(cur.wind_direction_10m)]);
    stats.push(['HUM', cur.relative_humidity_2m + '%']);
  } else {
    stats.push(['WIND', 'MAX ' + dl.wind_speed_10m_max[i].toFixed(0) + ' M/S ' + compass(dl.wind_direction_10m_dominant[i])]);
  }
  var pr = dl.precipitation_probability_max[i];
  stats.push(['PRECIP', pr == null ? '—' : pr + '%']);
  stats.push(['SUN', hhmm(dl.sunrise[i]) + '–' + hhmm(dl.sunset[i])]);
  $('hero-stats').innerHTML = stats.map(function (s) {
    return '<span><span class="k">' + s[0] + '</span><span class="v">' + s[1] + '</span></span>';
  }).join('');

  renderTrace();
  renderWeek();
  renderCarousel(false);
  renderSys();
}

// W-01 at full height (▲, channels.js): the week as 7 columns. The week's temperature runs through them as one
// line, hour by hour (weekLine): each box holds its own day's piece, on one scale for the whole week, and the
// pieces meet at the boxes' edges. Hidden at half height (style.css .met-week).
function renderWeek() {
  var dl = state.data.daily, n = dl.time.length, line = weekLine(n);
  var cols = '';
  for (var i = 0; i < n; i++) {
    var pr = dl.precipitation_probability_max[i];
    cols += '<div class="wk-day' + (i === 0 ? ' today' : '') + '">' +
      '<div class="wk-name">' + (i === 0 ? 'TODAY' : dayLabel(dl.time[i])) + '</div>' +
      '<div class="wk-icon">' + icon(dl.weather_code[i], true, false, false) + '</div>' +
      '<div class="wk-hi">' + t(dl.temperature_2m_max[i]) + '°</div>' +
      '<svg class="trace wk-line" viewBox="0 0 ' + WK_SEG + ' ' + WK_H + '" preserveAspectRatio="none">' + line(i) + '</svg>' +
      '<div class="wk-lo">' + t(dl.temperature_2m_min[i]) + '°</div>' +
      '<div class="wk-row"><span>RAIN</span>' + (pr == null ? '—' : pr + '%') + '</div>' +
      '<div class="wk-pr"><b style="width:' + (pr || 0) + '%"></b></div>' +
      '<div class="wk-row"><span>WIND</span>' + dl.wind_speed_10m_max[i].toFixed(0) + ' ' + compass(dl.wind_direction_10m_dominant[i]) + '</div>' +
      '<div class="wk-row"><span>SUN</span>' + hhmm(dl.sunrise[i]) + '</div>' +
      '<div class="wk-row"><span></span>' + hhmm(dl.sunset[i]) + '</div>' +
    '</div>';
  }
  $('met-week').innerHTML = cols;
}

// One day's piece of the week line, as SVG: its 24 hours across the box (edge to edge), the warmest and coldest
// hour as dots (the box gives the day's high and low in figures: daily values can round a degree apart from the
// hourly ones), 0° as a faint line, NOW in today's box. At each edge the line ends halfway to the next day's
// first hour, so neighbouring pieces meet at the same height.
var WK_SEG = 175, WK_H = 84; // a box's inner width (1324 px, 7 columns, 14 px gaps, 1 px borders) and the line's height
function weekLine(n) {
  var d = state.data, temps = d.hourly.temperature_2m, top = 10, bottom = WK_H - 10;
  var all = temps.slice(0, n * 24).filter(function (v) { return v != null; });
  var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
  if (hi - lo < 4) { var m = (hi + lo) / 2; lo = m - 2; hi = m + 2; }
  var y = function (v) { return bottom - (v - lo) / (hi - lo) * (bottom - top); };
  var x = function (hr) { return (hr + 0.5) / 24 * WK_SEG; };
  var at = function (k) { return temps[k] == null ? null : temps[k]; };
  var edge = function (a, b) { return a == null ? b : b == null ? a : (a + b) / 2; };
  var now = d.hourly.time.indexOf(d.current.time.slice(0, 13) + ':00');
  return function (i) {
    var s = i * 24, pts = [], svg = '', hiK = -1, loK = -1;
    var first = edge(at(s - 1), at(s)), last = edge(at(s + 23), at(s + 24));
    if (first != null) pts.push([0, y(first)]);
    for (var h = 0; h < 24; h++) {
      var v = at(s + h);
      if (v == null) continue;
      pts.push([x(h), y(v)]);
      if (hiK < 0 || v > temps[hiK]) hiK = s + h;
      if (loK < 0 || v < temps[loK]) loK = s + h;
    }
    if (last != null) pts.push([WK_SEG, y(last)]);
    if (lo < 0 && hi > 0) svg += '<line class="ref" x1="0" x2="' + WK_SEG + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/>';
    if (now >= s && now < s + 24) svg += '<line class="wk-now" x1="' + x(now - s) + '" x2="' + x(now - s) + '" y1="0" y2="' + WK_H + '"/>';
    if (pts.length > 1) svg += '<path class="line" d="' + smoothPath(pts) + '"/>';
    if (hiK >= 0) svg += '<circle class="dot" cx="' + x(hiK - s) + '" cy="' + y(temps[hiK]) + '" r="3"/>' +
      '<circle class="dot" cx="' + x(loK - s) + '" cy="' + y(temps[loK]) + '" r="3"/>';
    return svg;
  };
}

function smoothPath(P) { // Catmull-Rom -> cubic Bezier
  var path = 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1);
  for (var j = 0; j < P.length - 1; j++) {
    var p0 = P[j - 1] || P[j], p1 = P[j], p2 = P[j + 1], p3 = P[j + 2] || p2;
    path += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ',' +
      (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ',' +
      p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
  }
  return path;
}

function renderTrace() {
  var d = state.data, h = d.hourly, start, count = 24;
  if (state.day === 0) {
    var nowHour = d.current.time.slice(0, 13);
    start = 0;
    while (start < h.time.length && h.time[start].slice(0, 13) < nowHour) start++;
  } else {
    start = h.time.indexOf(d.daily.time[state.day] + 'T00:00');
  }
  var pts = [];
  for (var k = 0; k < count && start + k < h.time.length; k++) pts.push(start + k);
  if (pts.length < 2) { $('trace').innerHTML = ''; return; }

  var W = 1300, top = 24, bottom = 66, temps = pts.map(function (ix) { return h.temperature_2m[ix]; });
  var lo = Math.min.apply(null, temps), hi = Math.max.apply(null, temps);
  if (hi - lo < 2) { var m = (hi + lo) / 2; lo = m - 1; hi = m + 1; }
  var x = function (k) { return 20 + k * (W - 40) / (pts.length - 1); };
  var y = function (v) { return bottom - (v - lo) / (hi - lo) * (bottom - top); };

  // smooth path (Catmull-Rom -> Bezier)
  var path = smoothPath(temps.map(function (v, k) { return [x(k), y(v)]; }));
  var refV = (lo <= 0 && hi >= 0) ? 0 : (lo + hi) / 2;
  var svg = '<defs><filter id="glow" x="-5%" y="-50%" width="110%" height="200%">' +
    '<feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
  svg += '<line class="ref" x1="0" x2="' + W + '" y1="' + y(refV) + '" y2="' + y(refV) + '"/>';
  svg += '<text class="tm" x="' + (W - 4) + '" y="' + (y(refV) - 8) + '" text-anchor="end">' + t(refV) + '°</text>';
  // precipitation chance as bars along the bottom
  pts.forEach(function (ix, k) {
    var pp = h.precipitation_probability[ix] || 0;
    if (pp >= 5) svg += '<rect class="bar" x="' + (x(k) - 5) + '" y="' + (84 - pp * 0.16) + '" width="10" height="' + (pp * 0.16) + '"/>';
  });
  svg += '<path class="line" d="' + path + '"/>';
  pts.forEach(function (ix, k) {
    if (k % 3 !== 0) return;
    svg += '<circle class="dot" cx="' + x(k) + '" cy="' + y(temps[k]) + '" r="3"/>';
    svg += '<text class="lbl" x="' + x(k) + '" y="' + (y(temps[k]) - 9) + '" text-anchor="middle">' + t(temps[k]) + '°</text>';
    svg += '<text class="tm" x="' + x(k) + '" y="100" text-anchor="middle">' + (state.day === 0 && k === 0 ? 'NOW' : hhmm(h.time[ix])) + '</text>';
  });
  $('trace').innerHTML = svg;
}

/* sidebar carousel: rotates through the 7 days. ◀ ▶ step it and pin it (it stops rotating);
   W-01 always shows today. Back, or 30 s without a key, lets it rotate again. */
var car = { idx: 0, pinned: false, at: 0 };
var PIN_MS = 30000;
function renderCarousel(animate) {
  var dl = state.data.daily, i = car.idx;
  var card = $('car-card');
  var pr = dl.precipitation_probability_max[i];
  card.innerHTML = '<div class="car-day">' + (i === 0 ? 'TODAY' : dayLabel(dl.time[i])) + '</div>' +
    '<div class="car-icon">' + icon(dl.weather_code[i], true, true, true) + '</div>' +
    '<div class="car-range">' + t(dl.temperature_2m_max[i]) + '° <span class="lo">/ ' + t(dl.temperature_2m_min[i]) + '°</span></div>' +
    '<div class="car-cond">' + describe(dl.weather_code[i])[0] + (pr != null ? ' · ' + pr + '%' : '') + '</div>';
  if (animate) { card.classList.remove('anim'); void card.offsetWidth; card.classList.add('anim'); }
  var dots = '';
  for (var k = 0; k < dl.time.length; k++) dots += '<i' + (k === i ? ' class="on"' : '') + '></i>';
  $('car-dots').innerHTML = dots;
  $('car-idx').textContent = (i + 1) + '/' + dl.time.length;
  document.querySelector('.carousel').classList.toggle('pinned', car.pinned);
}
function carouselStep() {
  if (car.pinned && Date.now() - car.at > PIN_MS) { car.pinned = false; renderCarousel(false); }
  if (!state.data || car.pinned) return;
  car.idx = (car.idx + 1) % state.data.daily.time.length;
  renderCarousel(true);
}

function renderSys() {
  var p = state.place;
  $('sys-link').textContent = state.data ? 'OPEN-METEO' : 'OFFLINE';
  $('sys-pos').textContent = p ? places.pos(p.lat, p.lon) : '—';
  if (state.retryAt) { // the last sync failed: say so, and when it tries again
    var left = Math.max(1, Math.ceil((state.retryAt - Date.now()) / 60000));
    $('sys-sync').textContent = (navigator.onLine === false ? 'OFFLINE' : 'FAILED') + ' · RETRY ' + left + ' MIN';
    $('sys-sync').classList.add('stale');
  } else if (state.updatedAt) {
    var mins = Math.round((Date.now() - state.updatedAt) / 60000);
    $('sys-sync').textContent = mins < 1 ? 'JUST NOW' : mins + ' MIN AGO';
    $('sys-sync').classList.toggle('stale', mins > 45);
  }
}

function tick() {
  var n = locNow();
  $('clock-time').textContent = pad(n.getUTCHours()) + ':' + pad(n.getUTCMinutes());
  $('clock-date').textContent = WD[n.getUTCDay()] + ' ' + n.getUTCDate() + ' ' + MO[n.getUTCMonth()];
  renderSys();
}

/* ---------- load ---------- */
// After a failed sync: try again after 1, 2, 5, then every 15 minutes, until one works.
var RETRY_MIN = [1, 2, 5, 15], LOAD_STUCK_MS = 30000;
function load() {
  // runs again when the current load ends; a load that hangs for 30 s no longer blocks the next ones
  if (state.loading && Date.now() - state.loadStart < LOAD_STUCK_MS) { state.again = true; return; }
  var seq = state.loadSeq = (state.loadSeq || 0) + 1;
  state.loading = true; state.again = false; state.loadStart = Date.now();
  if (!state.data) showStatus(say('locating', 'LOCATING'), '', true);
  var placeP = state.place ? Promise.resolve(state.place) : locate(), asked = state.place;
  placeP.then(function (p) {
    if (seq !== state.loadSeq || (state.place && state.place !== asked)) throw new Error('superseded'); // a newer load or place
    asked = state.place = p;
    log('POSITION ' + places.label(p).toUpperCase() + (p.approx ? ' [APPROX]' : ''), true);
    if (!state.data && !(state.locatingUntil > Date.now())) showStatus('RECEIVING FORECAST', '', true);
    log('REQUESTING FORECAST FROM OPEN-METEO');
    return forecast(p);
  }).then(function (data) {
    if (state.place !== asked) throw new Error('superseded');
    var wait = (state.locatingUntil || 0) - Date.now(); // a place was just picked: LOCATING stays its 1 to 2 s
    if (wait > 0) return new Promise(function (res) { setTimeout(function () { res(data); }, wait); });
    return data;
  }).then(function (data) {
    if (seq !== state.loadSeq || state.place !== asked) throw new Error('superseded');
    state.data = data;
    state.updatedAt = Date.now();
    state.fails = 0; state.retryAt = 0; clearTimeout(state.retryTimer);
    var c = data.current;
    log('FORECAST RECEIVED. ' + t(c.temperature_2m) + '°C, ' + describe(c.weather_code)[0]);
    render();
    tick();
  }).catch(function (e) {
    if (e.message === 'superseded') return;
    state.fails = (state.fails || 0) + 1;
    var mins = RETRY_MIN[Math.min(state.fails, RETRY_MIN.length) - 1];
    state.retryAt = Date.now() + mins * 60000;
    clearTimeout(state.retryTimer);
    state.retryTimer = setTimeout(load, mins * 60000);
    log('LINK FAILURE: ' + e.message.toUpperCase() + ' · RETRY IN ' + mins + ' MIN');
    if (state.data) { renderSys(); return; } // keep showing the last forecast
    showStatus('NO SIGNAL', 'Could not reach the weather service (' + e.message + '). Check the TV’s internet connection. Trying again in ' + mins + ' min, or press OK now.');
  }).then(function () {
    if (seq !== state.loadSeq) return; // a newer load took over
    state.loading = false;
    if (state.again) { load(); return; }
    if (window.boot) boot.ready(!!state.data); // lift the boot screen once the first load ends
  });
}

/* ---------- W-02 music: Spotify Web API (what your account is playing on any device) ---------- */
var DEMO = /[?&]demo\b/.test(location.search);
var music = { status: 'off', item: null, device: null, playing: false, progress: 0, at: 0, token: null, tokenExp: 0, lastId: null, backoffUntil: 0 };

function request(method, url, headers, body, timeoutMs) {
  return new Promise(function (resolve, reject) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.timeout = timeoutMs || 10000;
    Object.keys(headers || {}).forEach(function (k) { xhr.setRequestHeader(k, headers[k]); });
    xhr.onload = function () {
      var j = null;
      try { j = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch (e) { /* not JSON */ }
      resolve({ status: xhr.status, json: j });
    };
    xhr.onerror = function () { reject(new Error('network error')); };
    xhr.ontimeout = function () { reject(new Error('timeout')); };
    xhr.send(body || null);
  });
}

// The Spotify login lives in the TV's storage, put there by the QR link (link.js, #8). Versions up to
// 1.2.0 carried it in the package (spotify-config.js) and kept only the refresh token here: without its
// Client ID that token can't be used, so it goes, and the TV asks for a link once.
if (!localStorage.getItem('sp_client')) localStorage.removeItem('sp_refresh');
localStorage.removeItem('sp_seed'); localStorage.removeItem('sp_client_last'); // older link versions

// The poller and the TV speaker both ask for tokens: share one refresh, since a
// rotated refresh token can't be used twice.
var tokenInFlight = null;
function accessToken() {
  if (music.token && Date.now() < music.tokenExp - 60000) return Promise.resolve(music.token);
  if (tokenInFlight) return tokenInFlight;
  var login = link.stored();
  if (!login) return Promise.reject(Object.assign(new Error('not linked'), { relogin: true }));
  var body = 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(login.refreshToken) +
    '&client_id=' + encodeURIComponent(login.clientId);
  tokenInFlight = request('POST', 'https://accounts.spotify.com/api/token',
    { 'Content-Type': 'application/x-www-form-urlencoded' }, body).then(function (r) {
    if (r.status !== 200 || !r.json || !r.json.access_token) {
      // invalid_grant: the login was revoked or expired; invalid_client: the household's Spotify app is gone
      var bad = r.json && (r.json.error === 'invalid_grant' || r.json.error === 'invalid_client');
      var err = new Error(bad ? 'login expired' : 'token HTTP ' + r.status);
      err.relogin = bad;
      throw err;
    }
    music.token = r.json.access_token;
    music.tokenExp = Date.now() + r.json.expires_in * 1000;
    music.scope = r.json.scope || '';
    if (r.json.refresh_token) localStorage.setItem('sp_refresh', r.json.refresh_token); // Spotify rotates it
    startSpeaker();
    return music.token;
  });
  tokenInFlight.then(function () { tokenInFlight = null; }, function () { tokenInFlight = null; });
  return tokenInFlight;
}

/* ---------- TV speaker: Spotify Web Playback SDK (needs Premium) ----------
   The app shows up in Spotify Connect as "WeatherNet 1000" and plays through the TV's
   current sound output. Pick it in Spotify, or press Play on the remote. */
// Closing the app removes the TV player, and Spotify stops or carries on elsewhere. So every start
// takes the sound to the TV: the 'ready' listener moves playback here (decided 2026-12-10).
// A local dev copy (dev/client.js) doesn't, so running it never pulls the music off the TV.
var DEV = window.WN_DEV || null;
var speaker = { state: 'off', player: null, deviceId: null, wantPlay: !DEV || DEV.sound, everReady: false, wasPlayingHere: false, needsKey: false, wantAlbum: null };
var PLAYER_NAME = DEV ? 'WeatherNet 1000 (dev)' : 'WeatherNet 1000'; // how Spotify lists this player
localStorage.removeItem('sp_tv_at'); // no longer used

function hasScope(s) { return (' ' + (music.scope || '') + ' ').indexOf(' ' + s + ' ') >= 0; }

function startSpeaker() {
  if (speaker.state !== 'off' || DEMO) return;
  if (!hasScope('streaming')) {
    speaker.state = 'nologin';
    log('SPEAKER LOCKED · RE-UPLINK TO GRANT SOUND CLEARANCE');
    relink();
    return;
  }
  speaker.state = 'loading';
  if (window.Spotify && Spotify.Player) { createPlayer(); return; } // after a new link: the player code is already here
  window.onSpotifyWebPlaybackSDKReady = createPlayer;
  var s = document.createElement('script');
  s.src = 'https://sdk.scdn.co/spotify-player.js';
  s.onerror = function () { speaker.state = 'off'; log('PLAYER MODULE WON\'T LOAD · RETRYING'); };
  document.head.appendChild(s);
}

function speakerFail(msg) {
  speaker.state = 'failed'; speaker.deviceId = null;
  log('SPEAKER: ' + msg.toUpperCase());
}

// a new login (maybe another account): drop the old player, so the next start makes one for it
function resetSpeaker() {
  if (speaker.player) { try { speaker.player.disconnect(); } catch (e) { /* already gone */ } }
  speaker.player = null; speaker.deviceId = null; speaker.state = 'off';
  speaker.everReady = false; speaker.wasPlayingHere = false; speaker.needsKey = false; speaker.wantAlbum = null;
}

function createPlayer() {
  var p = new Spotify.Player({
    name: PLAYER_NAME,
    volume: 1,
    getOAuthToken: function (cb) {
      accessToken().then(cb, function (e) { log('SPEAKER: ' + e.message.toUpperCase()); });
    }
  });
  p.addListener('ready', function (e) {
    var back = speaker.everReady;
    speaker.state = 'ready'; speaker.deviceId = e.device_id; speaker.everReady = true;
    if (!back) {
      log('SPEAKER ARMED · PICK "' + PLAYER_NAME.toUpperCase() + '" IN SPOTIFY OR PRESS PLAY');
      if (speaker.wantAlbum) playAlbum(speaker.wantAlbum); else if (speaker.wantPlay) playHere();
    } else if (speaker.wantAlbum) { // picked while the speaker was away
      speaker.wasPlayingHere = false;
      playAlbum(speaker.wantAlbum);
    } else if (speaker.wasPlayingHere) { // the connection came back while the music was on this TV
      speaker.wasPlayingHere = false;
      log('SPEAKER BACK ONLINE · RESUMING BROADCAST');
      moveHere();
    } else log('SPEAKER BACK ONLINE');
    renderMusic();
  });
  p.addListener('not_ready', function () {
    speaker.wasPlayingHere = onTv() && music.playing; // a pause by the viewer is not resumed
    speaker.state = 'connecting'; speaker.deviceId = null;
    log('SPEAKER LOST IN THE FOG · RECONNECTING');
    renderMusic();
  });
  p.addListener('player_state_changed', function (s) {
    if (s && !s.paused) radio.yieldTo(false); // one sound at a time (#45)
    if (s && !s.paused && speaker.needsKey) { speaker.needsKey = false; renderMusic(); } // sound is on
  });
  p.addListener('initialization_error', function (e) { speakerFail('NOT SUPPORTED ON THIS TERMINAL (' + e.message + ')'); });
  // A refused account (#38) keeps its login, an expired or revoked one links again; anything else (a Spotify
  // hiccup, the network) keeps the login and tries the speaker again in a minute.
  p.addListener('authentication_error', function () {
    speakerFail('CLEARANCE REJECTED');
    function later() { log('SPEAKER: RETRYING IN 1 MIN'); setTimeout(function () { if (speaker.state === 'failed' && link.stored()) { resetSpeaker(); startSpeaker(); } }, 60000); }
    accessToken().then(function (tok) {
      return request('GET', 'https://api.spotify.com/v1/me/player', { Authorization: 'Bearer ' + tok });
    }).then(function (r) {
      if (r.status === 403) refused(r.json); else if (r.status === 401) relink(); else later();
    }, function (e) { if (e && e.relogin) relink(); else later(); });
  });
  p.addListener('account_error', function () { speakerFail('NEEDS PREMIUM CLEARANCE'); });
  p.addListener('playback_error', function (e) { log('SPEAKER PLAYBACK ERROR: ' + e.message.toUpperCase()); });
  p.addListener('autoplay_failed', function () { // the TV wants a key press before it plays sound
    speaker.needsKey = true;
    log('SPEAKER: PRESS OK TO OPEN THE SPEAKERS');
    renderMusic();
  });
  speaker.player = p;
  speaker.state = 'connecting';
  p.connect().then(function (ok) { if (!ok) speakerFail('COULD NOT CONNECT'); });
}

function onTv() { return !!(speaker.deviceId && music.device && music.device.id === speaker.deviceId); }

// Play key: start sound on the TV, or pause/resume when it already plays here.
function playHere() {
  if (DEMO) return;
  radio.yieldTo(true); // the viewer wants Spotify: the radio stops (#45)
  if (window.boot && !boot.done()) { boot.after(playHere); return; } // no sound until the loader is gone
  if (speaker.state === 'nologin') { log('SPEAKER LOCKED · RE-UPLINK TO GRANT SOUND CLEARANCE'); return; }
  if (speaker.state === 'failed') { log('SPEAKER OFFLINE'); return; }
  if (!speaker.deviceId) { speaker.wantPlay = true; log('SPEAKER WARMING UP…'); return; }
  speaker.wantPlay = false;
  if (speaker.player.activateElement) speaker.player.activateElement();
  if (onTv()) { speaker.player.togglePlay(); return; }
  moveHere();
}

// Moves Spotify playback to this TV and starts it. Never pauses, unlike the Play key.
function moveHere() {
  if (DEMO || !speaker.deviceId) return;
  if (window.boot && !boot.done()) { boot.after(moveHere); return; }
  log('REDIRECTING AUDIO TO THIS TERMINAL');
  accessToken().then(function (tok) {
    return request('PUT', 'https://api.spotify.com/v1/me/player',
      { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      JSON.stringify({ device_ids: [speaker.deviceId], play: true }));
  }).then(function (r) {
    if (r.status === 403) log('SPOTIFY REFUSED · PREMIUM CLEARANCE?');
    else if (r.status >= 300) log('SPEAKER: REDIRECT FAILED (HTTP ' + r.status + ')');
    else setTimeout(pollMusic, 1500);
  }, function (e) { log('SPEAKER: ' + e.message.toUpperCase()); });
}

/* Soundtracks: the official albums, for OST in the button row and Settings › Audio (settings.js).
   Checked on Spotify 2026-12-26: every track was playable (some albums are listed twice; one Witcher 3
   listing lacks tracks). To add one: Share › Copy link in Spotify; the id is the part after /album/. */
var SOUNDTRACKS = [
  { id: '6pYNEn4tMc6gdv5fIZf5yn', name: 'THE WITCHER 3', game: 'WILD HUNT', long: 'THE WITCHER 3: WILD HUNT', size: '55 TRACKS, 1 H 56 MIN' },
  { id: '00EiQjifmFTLcEazkCM7Rl', name: 'HEARTS OF STONE', game: 'THE WITCHER 3', long: 'THE WITCHER 3: HEARTS OF STONE', size: '11 TRACKS, 25 MIN' },
  { id: '1C1wp0FcQRAU74VfkDWwSV', name: 'BLOOD AND WINE', game: 'THE WITCHER 3', long: 'THE WITCHER 3: BLOOD AND WINE', size: '25 TRACKS, 59 MIN' },
  { id: '6ni2P4G5YLJ689WDGyjTGn', name: 'DIABLO II', game: '', long: 'DIABLO II', size: '17 TRACKS, 1 H 1 MIN' },
  { id: '1TIMPsHk76na9Cst58abP7', name: 'DIABLO III', game: '', long: 'DIABLO III', size: '23 TRACKS, 1 H 18 MIN' },
  { id: '30Qpwgol26uwWtTfYcki2b', name: 'DIABLO IV', game: '', long: 'DIABLO IV', size: '47 TRACKS, 2 H 47 MIN' },
  { id: '4YL4e4Kxk1VE7IvuYMnlmj', name: 'VESSEL OF HATRED', game: 'DIABLO IV', long: 'DIABLO IV: VESSEL OF HATRED', size: '33 TRACKS, 2 H 9 MIN' },
  { id: '6OLXEVN6KSOllsVNF95Ejy', name: 'LORD OF HATRED', game: 'DIABLO IV', long: 'DIABLO IV: LORD OF HATRED', size: '32 TRACKS, 2 H 34 MIN' }
];
function albumUri(a) { return 'spotify:album:' + a.id; }
function albumHere(a) { return onTv() && !!music.context && music.context.uri === albumUri(a); } // on this TV, playing or paused

// Starts an album on this TV. The one already here goes on instead of starting over.
function playAlbum(a) {
  speaker.wantAlbum = null;
  if (DEMO) { log('DEMO: NO SPOTIFY HERE'); return; }
  if (!link.stored()) { log('LINK SPOTIFY FIRST'); return; }
  if (window.boot && !boot.done()) { boot.after(function () { playAlbum(a); }); return; }
  if (speaker.state === 'nologin') { log('SPEAKER LOCKED · RE-UPLINK TO GRANT SOUND CLEARANCE'); return; }
  if (speaker.state === 'failed') { log('SPEAKER OFFLINE'); return; }
  radio.yieldTo(true); // one sound at a time (#45)
  speaker.wantAlbum = a; // until Spotify has it; the radio takes it back (radio.js)
  if (!speaker.deviceId) { log('SPEAKER WARMING UP…'); return; } // the 'ready' listener comes back here
  speaker.wantPlay = false;
  if (speaker.player.activateElement) speaker.player.activateElement();
  if (albumHere(a)) {
    speaker.wantAlbum = null;
    if (!music.playing) speaker.player.resume().then(function () { setTimeout(pollMusic, 1000); });
    return;
  }
  log('LOADING SOUNDTRACK: ' + a.long);
  (function ask(again) {
    accessToken().then(function (tok) {
      return request('PUT', 'https://api.spotify.com/v1/me/player/play?device_id=' + encodeURIComponent(speaker.deviceId),
        { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, JSON.stringify({ context_uri: albumUri(a) }));
    }).then(function (r) {
      if (speaker.wantAlbum !== a) return; // another album or the radio was started meanwhile
      // an old token, or Spotify doesn't know this fresh player yet: once more
      if (again && (r.status === 401 || r.status === 404)) {
        if (r.status === 401) music.token = null;
        setTimeout(function () { if (speaker.wantAlbum === a && speaker.deviceId) ask(false); }, 1500);
        return;
      }
      speaker.wantAlbum = null;
      if (r.status === 403) log('SPOTIFY REFUSED · PREMIUM CLEARANCE?');
      else if (r.status === 429) log('SPOTIFY IS BUSY · TRY AGAIN IN A MINUTE');
      else if (r.status >= 300) log('SOUNDTRACK FAILED (HTTP ' + r.status + ')');
      else setTimeout(pollMusic, 1500);
    }).catch(function (e) {
      if (speaker.wantAlbum === a) speaker.wantAlbum = null;
      if (e.relogin) { pollMusic(); return; } // shows the glyph again
      log('SPEAKER: ' + e.message.toUpperCase());
    });
  })(true);
}

function pollMusic(retried) {
  if (DEMO) return demoMusic();
  if (!link.stored()) { askForLink(music.status === 'relogin' ? 'relogin' : 'off'); return; }
  if (Date.now() < music.backoffUntil) return;
  accessToken().then(function (tok) {
    return request('GET', 'https://api.spotify.com/v1/me/player?additional_types=episode',
      { Authorization: 'Bearer ' + tok });
  }).then(function (r) {
    if (r.status === 401 && !retried) { music.token = null; return pollMusic(true); }
    if (r.status === 429) { music.backoffUntil = Date.now() + 30000; return; }
    if (r.status < 300 && (music.status === 'refused' || music.status === 'retrying')) granted();
    if (r.status === 204 || (r.status === 200 && (!r.json || !r.json.item))) {
      if (music.status !== 'idle') log('AUDIO: DEAD AIR');
      music.status = 'idle'; music.item = null; renderMusic(); return;
    }
    if (r.status === 403) { refused(r.json); return; } // #38: not on the roster; the login stays
    if (r.status !== 200) throw new Error('player HTTP ' + r.status);
    var j = r.json;
    music.item = j.item; music.device = j.device; music.playing = j.is_playing;
    music.context = j.context; music.shuffle = j.shuffle_state; music.repeat = j.repeat_state; // for W-02 at full height
    music.progress = j.progress_ms || 0; music.at = Date.now();
    music.status = j.is_playing ? 'playing' : 'paused';
    if (j.item.id !== music.lastId) {
      music.lastId = j.item.id;
      log('INTERCEPTED: ' + j.item.name + ' — ' + artistNames(j.item));
    }
    renderMusic();
  }).catch(function (e) {
    if (e.relogin) { // the login was revoked or expired: forget it and show the QR code again
      if (link.stored()) log('SPOTIFY CLEARANCE REVOKED · SCAN THE GLYPH AGAIN');
      relink();
      return;
    }
    if (music.status === 'refused') return; // still refused as far as we know: ACCESS DENIED stays, the next poll tells
    if (music.status !== 'error') log('AUDIO LINK FAILURE: ' + e.message);
    if (!music.item) { music.status = 'error'; renderMusic(); }
  });
}

/* #38: Spotify refuses the account. A development-mode Spotify app answers 403 to every account that isn't
   listed under the app's User Management (at most 5). The login stays (no new glyph, no loop): W-02 says what
   to do, polls once a minute, and OK retries at once. Settings › Audio still switches or unlinks the account. */
function refused(j) {
  var msg = (j && j.error && j.error.message) || '', again = music.status === 'refused' || music.status === 'retrying';
  music.roster = !msg || /regist|dashboard|developer|user management/i.test(msg); // only blame the roster when it is that
  music.refuseMsg = msg;
  if (music.status === 'retrying') log(music.roster ? 'STILL NOT ON THE ROSTER' : 'STILL REFUSED');
  else if (!again) log(music.roster ? 'ACCESS DENIED · ACCOUNT NOT ON THE ROSTER · ADD IT UNDER USER MANAGEMENT'
    : 'SPOTIFY REFUSED ACCESS: ' + msg.toUpperCase());
  music.status = 'refused'; music.item = null;
  music.backoffUntil = Date.now() + 60000;
  renderMusic();
}
function granted() {
  log('ACCESS GRANTED · WELCOME TO THE ROSTER');
  music.backoffUntil = 0;
  if (speaker.state === 'failed' || speaker.state === 'off') { resetSpeaker(); startSpeaker(); }
}
function retryAccess() {
  music.status = 'retrying'; music.backoffUntil = 0;
  log('RETRYING CLEARANCE');
  renderMusic();
  pollMusic();
}

// The key W-02's prompts name: OK on the remote, a tap on W-02 on a touch screen (touch.js, #14)
function okWord() { return window.touch && touch.on ? 'TAP' : 'OK'; }
// W-02 is waiting for OK: the TV wants a key press for sound, a refused account (#38), or a dead glyph
function wantsOk() {
  return speaker.needsKey || music.status === 'refused' ||
    ((link.state === 'expired' || link.state === 'failed') && !link.stored() && !linkSkipped());
}

function artistNames(item) {
  if (item.artists) return item.artists.map(function (a) { return a.name; }).join(', ');
  if (item.show) return item.show.name; // podcast episode
  return '';
}
function mmss(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + pad(s % 60); }

// Text that changes types in letter by letter behind a block cursor; the cursor then blinks three
// times and goes. Used for the song title, the OPERATOR row and W-01's place (#15).
// now: show it at once. The element's first text, and anything while the loader covers the screen, also come at once.
function typeIn(el, text, now) {
  var t = el.wnType || (el.wnType = { text: null, timer: 0 });
  if (t.text === text && !now) return; // no real change: a typing in progress carries on
  clearTimeout(t.timer);
  var first = t.text === null;
  t.text = text;
  if (now || first || (window.boot && !boot.done())) { el.textContent = text; return; }
  function html(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;'); }
  var pos = 0;
  function step() {
    var end = pos >= text.length;
    el.innerHTML = html(text.slice(0, pos)) + '<span class="cur' + (end ? ' end' : '') + '">&nbsp;</span>';
    if (end) { t.timer = setTimeout(function () { el.textContent = text; }, 1250); return; } // three blinks, then just the text
    pos++;
    t.timer = setTimeout(step, 30 + Math.random() * 30); // about 45 ms a letter, a little uneven
  }
  step();
}

// The song title. On a new song the old title goes at once and the new one types in.
// Status messages (no playback, errors) and the first title after them appear at once.
var trk = { target: '', shown: false };
function setTrack(text, idle) {
  var el = $('track');
  el.classList.toggle('idle', !!idle);
  typeIn(el, text, idle || !trk.shown);
  trk.target = text;
  trk.shown = !idle;
}

// W-02 while a track is loaded: SOURCE, OPERATOR and ARCHIVE rows left, the wave on the right half (#32).
// Idle, error and the QR link keep their one-line message instead.
function rowsView(on) {
  var p = layout.panel('TV');
  if (p) p.classList.toggle('rows', on);
}
function setRow(id, text, type) { // a row with no value is left out; only `type` rows type in on a change
  var el = $(id);
  el.parentNode.classList.toggle('none', !text);
  typeIn(el, text || '', !type || !text);
}

// The ruler in W-02's header lights up to the playing device's volume, with the number by the tag (#32).
// A device that can't report it, nothing playing, or no login: the plain ruler, no number.
function renderVolume() {
  var p = layout.panel('TV');
  if (!p) return;
  var r = p.querySelector('.ruler'), d = music.device, on = (DEMO || link.stored()) && music.item &&
    (music.status === 'playing' || music.status === 'paused') && d && d.supports_volume !== false && typeof d.volume_percent === 'number';
  var fill = r.firstChild || r.appendChild(document.createElement('i'));
  r.classList.toggle('vol', !!on);
  fill.style.width = on ? Math.max(0, Math.min(100, d.volume_percent)) + '%' : '0';
  $('vol-num').textContent = on ? d.volume_percent + '%' : '';
}

/* ---------- W-02 without a Spotify login: the QR link (link.js, #8) ----------
   The music panel shows a QR code for the phone. SKIP AUDIO in the button row (or Settings › Audio) hides
   it (the weather works without music) and WAKE AUDIO brings it back; OK makes a new code after it expired or failed. */
function linkSkipped() { return localStorage.getItem('sp_skip') === '1'; }

// the stored login can't be used: forget it, and show the QR code for a new one
function relink() {
  link.forget(); music.token = null; music.item = null;
  link.stop(); link.state = null; // always a fresh code
  askForLink('relogin');
}

function askForLink(why) {
  music.status = why;
  if (!DEMO && !linkSkipped() && (!link.state || link.state === 'linked')) link.start(onLinkChange);
  renderMusic();
}

function onLinkChange(l) {
  if (l.state === 'linked') {
    log('UPLINK ESTABLISHED' + (l.name ? ' · WELCOME, ' + l.name.toUpperCase() : ''));
    music.token = l.access.token; music.tokenExp = l.access.exp; music.scope = l.access.scope;
    music.status = 'idle'; music.backoffUntil = 0;
    resetSpeaker();
    startSpeaker();
    pollMusic();
    return;
  }
  if (l.state === 'failed') log('UPLINK FAILED: ' + l.reason);
  if (l.state === 'no-client') log('NO CLIENT ID · SET SPOTIFY_CLIENT_ID AND DEPLOY AGAIN');
  if (l.state === 'relay-down') log('RELAY TOWER NTFY.SH DARK · RETRYING');
  renderMusic();
}

function newLinkCode() { link.start(onLinkChange); renderMusic(); }

function toggleLinkSkip() {
  if (linkSkipped()) { localStorage.removeItem('sp_skip'); newLinkCode(); return; }
  localStorage.setItem('sp_skip', '1');
  link.stop(); link.state = null;
  log('AUDIO SUBSYSTEM DORMANT · WAKE AUDIO TO RESUME');
  renderMusic();
}

function linkView(on) {
  var p = layout.panel('TV');
  if (p) p.classList.toggle('linking', on);
}

// W-02's title: the linked Spotify account's name, the way W-01 shows the place
var nameAsked = false;
function renderOperator() {
  var s = link.stored();
  $('operator').textContent = DEMO ? 'DEMO' : !s ? 'NO UPLINK' : s.name || 'SPOTIFY';
  if (s && !s.name && !nameAsked && !DEMO) { // a login saved without its name: ask Spotify once
    nameAsked = true;
    accessToken().then(function (tok) {
      return request('GET', 'https://api.spotify.com/v1/me', { Authorization: 'Bearer ' + tok });
    }).then(function (r) {
      var n = r.status === 200 && r.json && (r.json.display_name || r.json.id);
      if (n && link.stored()) { localStorage.setItem('sp_name', n); renderOperator(); }
    }, function () { /* the name is only for show */ });
  }
}

function renderLink() {
  renderOperator();
  rowsView(false);
  renderVolume();
  var l = link, skipped = linkSkipped(), relogin = music.status === 'relogin';
  if (l.state === 'no-client') { // no Spotify app was built in at install: nothing to scan
    linkView(false);
    $('sys-audio').textContent = 'NO SIGNAL';
    drawWave(null, 0, false);
    $('track-meta').classList.remove('waiting');
    if (trk.target !== 'NO CLIENT ID') setTrack('NO CLIENT ID', true);
    $('track-meta').textContent = 'SET SPOTIFY_CLIENT_ID AND DEPLOY AGAIN';
    $('track-time').textContent = '';
    return;
  }
  linkView(!skipped);
  $('sys-audio').textContent = l.state === 'linking' && !skipped ? 'SYNCING' : 'NO SIGNAL';
  drawWave(null, 0, false);
  $('track-meta').classList.remove('waiting');
  if (skipped) {
    setTrack('AUDIO DORMANT', true);
    $('track-meta').textContent = 'WAKE AUDIO IN THE ROW BELOW';
    $('track-time').textContent = '';
    return;
  }
  var title = relogin ? 'UPLINK LOST' : say('uplink', 'UPLINK SPOTIFY'); // UPLINK LOST: the login expired or was removed in Spotify
  if (trk.target !== title || $('track').classList.contains('idle')) setTrack(title, false);
  var live = l.state === 'waiting' || l.state === 'relay-down' || l.state === 'linking';
  // The phone page takes the TV's theme (&t=, docs/login.html): a theme change draws a new glyph.
  var box = $('link-qr'), url = l.url + (window.display ? '&t=' + display.theme().id : '');
  if (live && box.getAttribute('data-url') !== url) { box.innerHTML = qr.svg(url); box.setAttribute('data-url', url); }
  box.classList.toggle('stale', !live);
  box.setAttribute('data-note', l.state === 'expired' ? 'DECAYED' : l.state === 'failed' ? 'FRIED' : '');
  $('link-steps').innerHTML = say('steps', ['SCAN THE GLYPH WITH YOUR HANDHELD', 'AUTHENTICATE WITH SPOTIFY COMMAND', 'AUDIO FEED MATERIALISES HERE'])
    .map(function (t, i) { return '<div><b>' + (i + 1) + '</b>' + t + '</div>'; }).join('');
  var meta = {
    waiting: 'LISTENING FOR YOUR HANDHELD · ' + mmss(Math.max(0, l.until - Date.now())),
    'relay-down': 'RELAY TOWER NTFY.SH DARK · RETRYING',
    linking: 'HANDSHAKE RECEIVED · SYNCING',
    failed: l.reason, // 'OK: NEW GLYPH' shows on the glyph
    expired: 'GLYPH HALF-LIFE REACHED'
  }[l.state] || 'FORGING ENCRYPTION KEYS';
  var el = $('track-meta');
  el.textContent = meta;
  el.classList.toggle('waiting', l.state === 'linking');
  linkClock();
}

// the code's time left, in the status line, every second
function linkClock() {
  $('track-time').textContent = '';
  if (link.state === 'waiting' && !linkSkipped()) $('track-meta').textContent = 'LISTENING FOR YOUR HANDHELD · ' + mmss(Math.max(0, link.until - Date.now()));
}

function renderMusic() {
  var it = music.item;
  if (!DEMO && !link.stored()) return renderLink();
  renderOperator();
  renderVolume();
  linkView(false);
  $('track-meta').classList.remove('waiting');
  var msgs = {
    idle: ['DEAD AIR', 'BROADCAST FROM ANY SPOTIFY DEVICE', 'CALM'],
    error: ['AUDIO LINK DOWN', 'SIGNAL LOST IN THE STATIC · RETRYING', 'ERR'],
    refused: music.roster
      ? ['ACCESS DENIED', 'NOT ON THE ROSTER · OWNER ADDS IT: SPOTIFY DASHBOARD › USER MANAGEMENT (MAX 5) · ' + okWord() + ' RETRIES', 'DENIED']
      : ['ACCESS DENIED', 'SPOTIFY REFUSED THIS ACCOUNT · ' + okWord() + ' RETRIES', 'DENIED'],
    retrying: ['ACCESS DENIED', 'RETRYING CLEARANCE', 'SYNCING']
  };
  if (!it || msgs[music.status]) {
    var m = msgs[music.status] || msgs.idle;
    rowsView(false);
    setTrack(m[0], true);
    $('track-meta').textContent = m[1];
    $('track-meta').classList.toggle('waiting', music.status === 'retrying');
    $('track-time').textContent = '';
    $('sys-audio').textContent = m[2];
    drawWave(null, 0, false);
    return;
  }
  var where = onTv() ? 'THIS TERMINAL' : music.device ? music.device.name : '';
  var album = it.album ? it.album.name : (it.show ? it.show.publisher : '');
  // why the TV is silent, when we know: it wants a key press, or its connection to Spotify dropped
  var here = onTv() || (speaker.everReady && music.device && music.device.name === PLAYER_NAME);
  if (!here) speaker.needsKey = false;
  var why = !here ? '' : speaker.needsKey ? (okWord() === 'OK' ? 'PRESS OK' : 'TAP HERE') + ' TO OPEN THE SPEAKERS' : speaker.state === 'connecting' ? 'SIGNAL LOST · REROUTING' : '';
  var p = layout.panel('TV'), fresh = !(p && p.classList.contains('rows')); // rows coming up: all at once
  rowsView(true);
  if (trk.target !== it.name) setTrack(it.name, false);
  setRow('row-source', why || where, false);
  setRow('row-operator', artistNames(it), !fresh);
  setRow('row-archive', album, false);
  $('track-meta').textContent = '';
  $('sys-audio').textContent = why ? (speaker.needsKey ? (okWord() === 'OK' ? 'PRESS OK' : 'TAP W-02') : 'REROUTING') :
    music.playing ? (onTv() ? 'BROADCASTING' : 'ON AIR') : 'HOLDING PATTERN';
  renderAudFull(it);
  musicTick();
}

/* ---------- W-02 at full height (▲, channels.js): the cover, the track's details and what plays next ----------
   The cover is cover.js. The details come with each poll; the queue is asked for only at full height, once a track. */
var CONTEXTS = { playlist: 'PLAYLIST', album: 'ALBUM', artist: 'ARTIST', show: 'PODCAST', collection: 'LIKED SONGS' };
function audFull() { var p = layout.panel('TV'); return !!p && p.classList.contains('full'); }
function renderAudFull(it) {
  if (window.cover) cover.show(it, music.playing);
  if (!audFull()) return;
  var al = it.album || {}, rows = [], d = music.device || {};
  var ctx = music.context ? CONTEXTS[music.context.type] || (/:collection$/.test(music.context.uri || '') ? 'LIKED SONGS' : '') : '';
  if (al.release_date) rows.push(['RELEASED', al.release_date.slice(0, 4) + (al.album_type ? ' · ' + al.album_type.toUpperCase() : '')]);
  if (it.track_number) rows.push(['TRACK', it.track_number + (al.total_tracks ? ' / ' + al.total_tracks : '') + (it.explicit ? ' · EXPLICIT' : '')]);
  if (it.release_date && !al.release_date) rows.push(['AIRED', it.release_date]); // a podcast episode
  rows.push(['LENGTH', mmss(it.duration_ms)]);
  if (ctx) rows.push(['FROM', ctx]);
  if (music.shuffle != null) rows.push(['SHUFFLE', music.shuffle ? 'ON' : 'OFF']);
  if (music.repeat) rows.push(['REPEAT', { off: 'OFF', track: 'THIS TRACK', context: 'ALL' }[music.repeat] || 'OFF']);
  if (d.type || d.volume_percent != null) rows.push(['DEVICE', [d.type ? d.type.toUpperCase() : '', d.volume_percent != null ? d.volume_percent + ' %' : ''].filter(Boolean).join(' · ')]);
  if (typeof it.popularity === 'number') {
    var cells = '', on = Math.round(it.popularity / 10);
    for (var c = 0; c < 10; c++) cells += '<i' + (c < on ? ' class="on"' : '') + '></i>';
    rows.push(['HEAT', '<span class="lv-bar">' + cells + '</span> ' + it.popularity]);
  }
  $('aud-info').innerHTML = rows.map(function (r) { return '<div class="lv-row"><span class="k">' + r[0] + '</span><span class="v">' + r[1] + '</span></div>'; }).join('');
  if (music.queueFor !== it.id) loadQueue(it.id);
  var q = music.queue || [];
  $('aud-next').innerHTML = !q.length ? '<div><span>' + (music.queueFor === it.id ? 'NOTHING QUEUED' : 'SCANNING THE QUEUE') + '</span></div>' :
    q.slice(0, 6).map(function (x, i) {
      return '<div><b>' + (i + 1) + '</b><span>' + escHtml(x.name + ' · ' + artistNames(x)) + '</span></div>';
    }).join('');
}
function escHtml(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function loadQueue(id) {
  music.queueFor = id; music.queue = null;
  if (DEMO) { music.queue = DEMO_SONGS.filter(function (x) { return x.id !== id; }); return; }
  accessToken().then(function (tok) {
    return request('GET', 'https://api.spotify.com/v1/me/player/queue', { Authorization: 'Bearer ' + tok });
  }).then(function (r) {
    if (music.queueFor !== id) return;
    music.queue = r.status === 200 && r.json && r.json.queue ? r.json.queue : [];
    if (music.item) renderAudFull(music.item);
  }).catch(function () { if (music.queueFor === id) { music.queue = []; } });
}

function musicTick() {
  var it = music.item;
  if (!DEMO && !link.stored()) { linkClock(); return; }
  if (!it || (music.status !== 'playing' && music.status !== 'paused')) return;
  var pos = music.progress + (music.playing ? Date.now() - music.at : 0);
  pos = Math.min(pos, it.duration_ms);
  $('track-time').textContent = mmss(pos) + ' / ' + mmss(it.duration_ms);
  drawWave(it.id || it.name, pos / it.duration_ms, music.playing);
}

// A wave unique to each track (seeded by its id); the bright part shows how far it has played.
function drawWave(seedStr, frac, live) {
  var p = layout.panel('TV'), half = !!(p && p.classList.contains('rows')); // the right half next to the rows (#32)
  var W = half ? 650 : 1300, mid = 90, n = half ? 40 : 64, pts = [];
  $('wave').setAttribute('viewBox', '0 0 ' + W + ' 180');
  var seed = 0, str = seedStr || 'idle';
  for (var c = 0; c < str.length; c++) seed = (seed * 31 + str.charCodeAt(c)) >>> 0;
  var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  var waves = [0, 1, 2, 3].map(function () { return { f: 1 + rnd() * 6, p: rnd() * 6.28, a: 10 + rnd() * 22 }; });
  var phase = live ? Date.now() / 900 : 0;
  for (var k = 0; k < n; k++) {
    var x = 10 + k * (W - 20) / (n - 1), u = k / (n - 1), yv = 0;
    waves.forEach(function (w, wi) { yv += w.a * Math.sin(u * w.f * 6.28 + w.p + (wi === 0 ? phase : 0)); });
    pts.push([x, mid - (seedStr ? yv : yv * 0.08)]);
  }
  var path = smoothPath(pts), hx = 10 + frac * (W - 20);
  var svg = '<defs><filter id="wglow" x="-5%" y="-50%" width="110%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/>' +
    '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '<clipPath id="cDone"><rect x="0" y="0" width="' + hx + '" height="180"/></clipPath>' +
    '<clipPath id="cTodo"><rect x="' + hx + '" y="0" width="' + (W - hx) + '" height="180"/></clipPath></defs>' +
    '<line class="ref" x1="0" x2="' + W + '" y1="' + mid + '" y2="' + mid + '"/>' +
    '<path class="todo" d="' + path + '" clip-path="url(#cTodo)"/>' +
    '<path class="done" d="' + path + '" clip-path="url(#cDone)"/>';
  if (seedStr) {
    var k2 = Math.round(frac * (n - 1));
    svg += '<circle class="head" cx="' + hx + '" cy="' + pts[Math.min(n - 1, Math.max(0, k2))][1] + '" r="7"/>';
  }
  $('wave').innerHTML = svg;
}

// ?demo: made-up songs that change every 15 seconds, to see the typed title without Spotify.
var DEMO_SONGS = [
  { id: 'demo1', name: 'Who Can It Be Now', duration_ms: 202000, artists: [{ name: 'Men At Work' }], album: { name: 'Business As Usual', release_date: '1981', album_type: 'album' } },
  { id: 'demo2', name: 'Fear of the Dark - 2015 Remaster', duration_ms: 438000, artists: [{ name: 'Iron Maiden' }], album: { name: 'Fear of the Dark', release_date: '1992', album_type: 'album' } },
  { id: 'demo3', name: 'Shock', duration_ms: 302000, artists: [{ name: 'Fear Factory' }], album: { name: 'Obsolete', release_date: '1998', album_type: 'album' } }
];
function demoMusic() {
  var k = Math.floor(Date.now() / 15000) % DEMO_SONGS.length;
  if (!music.item || music.item.id !== DEMO_SONGS[k].id) {
    music.item = DEMO_SONGS[k];
    music.device = { name: 'Living Room TV', type: 'TV', volume_percent: 72, supports_volume: true };
    music.context = { type: 'playlist' }; music.shuffle = false; music.repeat = 'context';
    music.playing = true; music.progress = 61000; music.at = Date.now(); music.status = 'playing';
    log('INTERCEPTED: ' + music.item.name + ' — ' + music.item.artists[0].name + ' (DEMO)');
  }
  renderMusic();
}

/* ---------- switch-off: an old CRT closing down, then exit ---------- */
// The picture squeezes into a bright horizontal line, the line shrinks to a dot, the dot fades: 1 second.
// CSS animations on their own layers (style.css), so the TV scales the picture without redrawing it.
// Only Back can show it: Home, Exit and power off hide the app before it can draw anything.
var crt = null;
function quit() {
  try { tizen.application.getCurrentApplication().exit(); } catch (err) { /* browser preview */ }
}
function switchOff() {
  if (crt) { quit(); return; } // Back again: close at once
  crt = true;
  radio.stop();
  document.body.className = 'crt-off';
  setTimeout(function () {
    quit();
    // Browser preview only (the TV has closed the app by now): bring the picture back.
    setTimeout(function () { document.body.className = ''; crt = null; }, 1200);
  }, 1000);
}

// OK while W-02 says PRESS OK FOR SOUND: the key press the TV wanted, so the player may start.
function soundOn() {
  speaker.needsKey = false;
  var p = speaker.player;
  if (!p) return;
  if (p.activateElement) p.activateElement();
  log('SPEAKERS OPEN');
  if (onTv()) p.resume().then(function () { setTimeout(pollMusic, 1000); });
  else moveHere();
  renderMusic();
}

function stepCard(dir) {
  if (!state.data) return;
  var n = state.data.daily.time.length, next = car.idx + dir;
  car.pinned = true; car.at = Date.now();
  if (next < 0 || next >= n) { renderCarousel(false); return; } // at the first or last day: stays, but pinned
  car.idx = next;
  renderCarousel(true);
}

/* ---------- remote control ---------- */
// The TV keeps media keys to itself unless the app asks for them.
try { ['MediaPlay', 'MediaPause', 'MediaPlayPause'].forEach(function (k) { tizen.tvinputdevice.registerKey(k); }); } catch (err) { /* browser preview */ }
document.addEventListener('keydown', function (e) {
  if (crt) { if (e.keyCode === 10009) switchOff(); return; } // switching off: only Back, to close at once
  switch (e.keyCode) {
    case 37: stepCard(-1); break;                                                        // left: 7-day card back
    case 39: stepCard(1); break;                                                         // right: 7-day card forward
    case 13:                                                                             // OK
      if (speaker.needsKey) { soundOn(); break; }
      if (music.status === 'refused') { retryAccess(); break; }                         // #38: try the same login again
      if ((link.state === 'expired' || link.state === 'failed') && !link.stored() && !linkSkipped()) { newLinkCode(); break; }
      log('MANUAL REFRESH'); load(); break;
    case 415: case 19: case 10252: if (!radio.playKey()) playHere(); break;              // Play / Pause / Play-Pause: the radio's when it played last
    case 10009:                                                                          // Back
      if (car.pinned && state.data) { car.pinned = false; renderCarousel(false); break; } // let the card rotate again
      switchOff();
      break;
  }
});

/* ---------- app version in the sidebar's grille (#24) ---------- */
// The version comes from the loader's footer (index.html bt-ver), which deploy.sh checks against config.xml.
// Shown in the place name's font, dimmed, over the grille's dots.
function versionLabel() {
  var g = document.querySelector('.grille'), v = $('bt-ver');
  var ver = v ? v.textContent.trim() : '';
  if (!g || !ver) return;
  var el = document.createElement('span');
  el.className = 'ver';
  el.textContent = 'V' + ver;
  g.appendChild(el);
}
versionLabel();

log('WEATHERNET ONLINE');
if (!DEMO && speaker.wantPlay) log('CLAIMING SPOTIFY AUDIO FOR THIS TERMINAL');
setInterval(tick, 10000);
setInterval(load, REFRESH_MS);
setInterval(carouselStep, 6000);
setInterval(pollMusic, 5000);
setInterval(musicTick, 1000);
pollMusic();
tick();
modelLines();
load();
