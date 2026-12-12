/* W-03 RAD · Rain radar (#13 proof of concept). Data: RainViewer's free radar tiles (api.rainviewer.com), no key.

   The last hour of radar (7 frames, 10 minutes apart) around the place, as a dot-matrix radar screen about
   900 km across, looping; the coastline dotted under it, range rings every 100 km and a sweep turning over it.
   RainViewer's free tiles stop at zoom 7 and have no forecast frames (nowcast) any more. The tiles' alpha
   channel says how strong the echo is; four levels are drawn (light, moderate, strong, heavy).
   Tiles come as images with CORS, are drawn into an off-screen canvas and read back once per frame; the loop
   then only repaints the dots. Frames already read are kept, so a reload fetches only the new ones. */
'use strict';
(function () {
  var MAPS = 'https://api.rainviewer.com/public/weather-maps.json';
  var FRAMES = 7, SPAN_KM = 900, STEP = 8, ANIM_MS = 450;
  var v = { every: 5 * 60000, frames: [], cache: {}, idx: 0, anim: 0, hold: 0 };
  var geo = null; // the projection for the place: zoom, centre in tile pixels, km per tile pixel, scale

  function project(p, w, h) {
    var lat = p.lat * live.RAD, kmpp0 = 156.543 * Math.cos(lat); // km per tile pixel at zoom 0, at this latitude
    var z = Math.max(3, Math.min(7, Math.round(Math.log(kmpp0 / 2.5) / Math.LN2)));
    var kmpp = kmpp0 / Math.pow(2, z), n = 256 * Math.pow(2, z);
    var cx = (p.lon + 180) / 360 * n;
    var cy = (1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * n;
    var s = w / (SPAN_KM / kmpp); // screen pixels per tile pixel
    return { z: z, n: n, cx: cx, cy: cy, kmpp: kmpp, s: s, w: w, h: h,
      x0: Math.floor((cx - w / 2 / s) / 256), x1: Math.floor((cx + w / 2 / s) / 256),
      y0: Math.floor((cy - h / 2 / s) / 256), y1: Math.floor((cy + h / 2 / s) / 256) };
  }
  function toScreen(g, lat, lon) {
    var la = Math.max(-85, Math.min(85, lat)) * live.RAD;
    var x = (lon + 180) / 360 * g.n, y = (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * g.n;
    if (x - g.cx > g.n / 2) x -= g.n; else if (g.cx - x > g.n / 2) x += g.n;
    var sx = g.w / 2 + (x - g.cx) * g.s, sy = g.h / 2 + (y - g.cy) * g.s;
    return (sx < -50 || sy < -50 || sx > g.w + 50 || sy > g.h + 50) ? null : [sx, sy];
  }

  function img(src) {
    return new Promise(function (ok) {
      var i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = function () { ok(i); };
      i.onerror = function () { ok(null); }; // a missing tile is empty sky, not a failed frame
      i.src = src;
    });
  }
  // One frame: its tiles into one canvas, then each dot's level (0 to 4) from the alpha under it.
  function readFrame(host, f, g) {
    var tw = g.x1 - g.x0 + 1, th = g.y1 - g.y0 + 1, jobs = [];
    for (var ty = g.y0; ty <= g.y1; ty++) {
      for (var tx = g.x0; tx <= g.x1; tx++) {
        var wx = ((tx % (g.n / 256)) + g.n / 256) % (g.n / 256);
        if (ty < 0 || ty >= g.n / 256) continue;
        jobs.push({ x: tx - g.x0, y: ty - g.y0, p: img(host + f.path + '/256/' + g.z + '/' + wx + '/' + ty + '/0/0_0.png') });
      }
    }
    return Promise.all(jobs.map(function (j) { return j.p; })).then(function (imgs) {
      if (imgs.every(function (i) { return !i; })) throw new Error('radar tiles');
      var c = document.createElement('canvas'), gx = c.getContext('2d');
      c.width = tw * 256; c.height = th * 256;
      imgs.forEach(function (i, k) { if (i) gx.drawImage(i, jobs[k].x * 256, jobs[k].y * 256); });
      var px = gx.getImageData(0, 0, c.width, c.height).data;
      var cols = Math.floor(g.w / STEP), rows = Math.floor(g.h / STEP), grid = new Uint8Array(cols * rows);
      for (var r = 0; r < rows; r++) {
        for (var q = 0; q < cols; q++) {
          var x = Math.floor(g.cx + ((q + 0.5) * STEP - g.w / 2) / g.s - g.x0 * 256);
          var y = Math.floor(g.cy + ((r + 0.5) * STEP - g.h / 2) / g.s - g.y0 * 256);
          if (x < 0 || y < 0 || x >= c.width || y >= c.height) continue;
          var a = px[(y * c.width + x) * 4 + 3];
          grid[r * cols + q] = !a ? 0 : a < 110 ? 1 : a < 150 ? 2 : a < 190 ? 3 : 4;
        }
      }
      return { time: f.time * 1000, path: f.path, grid: grid, cols: cols, rows: rows };
    });
  }

  // The radar's size: the panel less the side column. Half (a slot) or full height (▲, channels.js).
  function size() { var a = live.area('RAD'); return { w: a.w - 470, h: a.h }; }
  v.fits = function () { var z = size(); return !!geo && geo.w === z.w && geo.h === z.h; };

  // Frames read for one size and place are kept per size, so going back from full to half needs no new tiles.
  v.caches = {};
  v.load = function (p) {
    var z = size(), g = project(p, z.w, z.h), key = p.lat + ',' + p.lon + ',' + z.w + 'x' + z.h;
    var cache = v.caches[key] || {};
    g.key = key;
    return getJSON(MAPS, 10000).then(function (d) {
      var past = (d.radar && d.radar.past || []).slice(-FRAMES);
      if (!past.length) throw new Error('no radar frames');
      return Promise.all(past.map(function (f) {
        return cache[f.path] ? Promise.resolve(cache[f.path]) : readFrame(d.host, f, g);
      }));
    }).then(function (frames) {
      geo = g; v.frames = frames; v.idx = frames.length - 1; v.hold = 0;
      var keep = {}; frames.forEach(function (f) { keep[f.path] = f; });
      var keys = Object.keys(v.caches).filter(function (k) { return k !== key; }).slice(-1); // this size and one other
      var next = {}; keys.forEach(function (k) { next[k] = v.caches[k]; }); next[key] = keep; v.caches = next;
    });
  };

  // Layers: the dot grid and range rings under the rain; the coastline, ring labels and crosshair over it,
  // so the place stays readable in heavy rain. Only the rain layer repaints in the loop.
  v.draw = function () {
    if (!geo) return;
    var c = live.colors(), g = geo, bg = live.canvas('RAD', g.w, g.h, 'lv-cv');
    live.canvas('RAD', g.w, g.h, 'lv-rain');
    var top = live.canvas('RAD', g.w, g.h, 'lv-top');
    bg.clearRect(0, 0, g.w, g.h); top.clearRect(0, 0, g.w, g.h);
    bg.fillStyle = live.rgba(c.inkRgb, 0.12);
    for (var y = STEP / 2; y < g.h; y += STEP) for (var x = STEP / 2; x < g.w; x += STEP) bg.fillRect(x - 1, y - 1, 2, 2);
    bg.strokeStyle = live.rgba(c.inkRgb, 0.45); bg.lineWidth = 1; bg.setLineDash([2, 5]);
    top.font = '13px ' + c.font; top.fillStyle = c.label;
    [100, 200, 300, 400].forEach(function (km) {
      var r = km / g.kmpp * g.s;
      bg.beginPath(); bg.arc(g.w / 2, g.h / 2, r, 0, Math.PI * 2); bg.stroke();
      if (g.h / 2 - r > 10) top.fillText(km + ' KM', g.w / 2 + 6, g.h / 2 - r - 4);
    });
    live.coast(top, function (lat, lon) { return toScreen(g, lat, lon); }, c.ink, 2, [4, 3]);
    top.strokeStyle = c.hot; top.lineWidth = 2;
    top.beginPath(); top.moveTo(g.w / 2 - 14, g.h / 2); top.lineTo(g.w / 2 - 4, g.h / 2); top.moveTo(g.w / 2 + 4, g.h / 2); top.lineTo(g.w / 2 + 14, g.h / 2);
    top.moveTo(g.w / 2, g.h / 2 - 14); top.lineTo(g.w / 2, g.h / 2 - 4); top.moveTo(g.w / 2, g.h / 2 + 4); top.lineTo(g.w / 2, g.h / 2 + 14); top.stroke();
    var main = live.part('RAD', 'lv-main');
    main.style.width = g.w + 'px'; main.style.height = g.h + 'px';
    if (!main.querySelector('.lv-sweep')) { var sw = document.createElement('div'); sw.className = 'lv-sweep'; main.appendChild(sw); }
    paint();
  };

  function level(n) { return ['NONE', 'LIGHT', 'MODERATE', 'STRONG', 'HEAVY'][n]; }
  function paint() {
    var f = v.frames[v.idx];
    if (!f || !geo) return;
    var c = live.colors(), g = geo, ctx = live.canvas('RAD', g.w, g.h, 'lv-rain');
    ctx.clearRect(0, 0, g.w, g.h);
    var fills = [null, live.rgba(c.litRgb, 0.25), live.rgba(c.litRgb, 0.45), live.rgba(c.litRgb, 0.75), c.hot];
    for (var r = 0; r < f.rows; r++) {
      for (var q = 0; q < f.cols; q++) {
        var l = f.grid[r * f.cols + q];
        if (!l) continue;
        ctx.fillStyle = fills[l];
        ctx.fillRect(q * STEP + 1, r * STEP + 1, STEP - 2, STEP - 2);
      }
    }
    sideInfo(f);
  }

  function sideInfo(f) {
    var last = v.frames[v.frames.length - 1], first = v.frames[0], g = geo;
    var cq = Math.floor(f.cols / 2), cr = Math.floor(f.rows / 2), here = 0, near = null, wet = 0;
    for (var r = 0; r < last.rows; r++) {
      for (var q = 0; q < last.cols; q++) {
        var l = last.grid[r * last.cols + q];
        if (!l) continue;
        wet++;
        if (Math.abs(q - cq) <= 1 && Math.abs(r - cr) <= 1) here = Math.max(here, l);
        var dx = (q - cq) * STEP, dy = (r - cr) * STEP, d = Math.sqrt(dx * dx + dy * dy) / g.s * g.kmpp;
        if (!near || d < near.d) near = { d: d, dx: dx, dy: dy };
      }
    }
    var cover = wet / (last.rows * last.cols), cover0 = first.grid.reduce(function (n, l) { return n + (l ? 1 : 0); }, 0) / first.grid.length;
    var trend = cover - cover0 > 0.03 ? 'GROWING' : cover0 - cover > 0.03 ? 'EASING' : 'STEADY';
    var ago = Math.round((last.time - f.time) / 60000);
    var dots = v.frames.map(function (fr, i) { return i === v.idx ? 'lit' : i < v.idx ? 'on' : ''; });
    var bar = '<span class="lv-bar">' + dots.map(function (k) { return '<i' + (k ? ' class="' + k + '"' : '') + '></i>'; }).join('') + '</span>';
    live.side('RAD',
      '<div class="lv-big">' + live.clock(f.time) + '</div>' +
      '<div class="lv-row"><span class="k">LOOP</span><span class="v">' + bar + ' ' + (ago ? '−' + ago + ' MIN' : 'LATEST') + '</span></div>' +
      '<div class="lv-head">AT POSITION</div>' +
      '<div class="lv-say">' + (here ? level(here) + ' ' + 'ECHO OVERHEAD' : 'NO ECHO OVERHEAD') + '</div>' +
      '<div class="lv-row"><span class="k">NEAREST</span><span class="v' + (near && near.d < 30 ? ' hot' : '') + '">' +
        (here ? 'HERE' : near ? Math.round(near.d) + ' KM ' + compass((Math.atan2(near.dx, -near.dy) / live.RAD + 360) % 360) : 'NONE IN RANGE') + '</span></div>' +
      '<div class="lv-row"><span class="k">COVER</span><span class="v">' + Math.round(cover * 100) + ' %</span></div>' +
      '<div class="lv-row"><span class="k">TREND</span><span class="v">' + trend + '</span></div>' +
      (live.area('RAD').h > 600 ? more(last, cq, cr, g) : ''));
  }

  // At full height (▲): the cover in each frame of the loop, and the nearest echo in each of 8 directions.
  function more(last, cq, cr, g) {
    var near = [null, null, null, null, null, null, null, null], NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (var r = 0; r < last.rows; r++) for (var q = 0; q < last.cols; q++) {
      if (!last.grid[r * last.cols + q]) continue;
      var dx = (q - cq) * STEP, dy = (r - cr) * STEP, d = Math.sqrt(dx * dx + dy * dy) / g.s * g.kmpp;
      var k = Math.round(((Math.atan2(dx, -dy) / live.RAD + 360) % 360) / 45) % 8;
      if (near[k] == null || d < near[k]) near[k] = d;
    }
    var frames = v.frames.map(function (fr) {
      if (fr.cover == null) fr.cover = fr.grid.reduce(function (n, l) { return n + (l ? 1 : 0); }, 0) / fr.grid.length;
      var pc = Math.round(fr.cover * 100), cells = Math.round(fr.cover * 10), bar = '';
      for (var c = 0; c < 10; c++) bar += '<i' + (c < cells ? ' class="on"' : '') + '></i>';
      return '<div class="lv-row"><span class="k">' + live.clock(fr.time) + '</span><span class="v"><span class="lv-bar">' + bar + '</span> ' + pc + ' %</span></div>';
    }).join('');
    var dirs = NAMES.map(function (nm, k) {
      return '<span><b>' + nm + '</b><span class="' + (near[k] != null && near[k] < 30 ? 'hot' : '') + '">' +
        (near[k] == null ? '—' : near[k] < 5 ? '0' : Math.round(near[k])) + '</span></span>';
    });
    return '<div class="lv-head">NEAREST ECHO · KM</div><div class="lv-grid">' + dirs.join('') + '</div>' +
      '<div class="lv-head">COVER · LOOP</div>' + frames;
  }

  v.start = function () {
    clearInterval(v.anim);
    v.anim = setInterval(function () {
      if (!v.frames.length) return;
      if (v.idx === v.frames.length - 1 && v.hold++ < 4) return; // the latest frame stays a little longer
      v.hold = 0;
      v.idx = (v.idx + 1) % v.frames.length;
      paint();
    }, ANIM_MS);
  };
  v.stop = function () { clearInterval(v.anim); };

  live.register('RAD', v);
})();
