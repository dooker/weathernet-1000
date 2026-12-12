/* The album cover in W-02 at full height (▲, channels.js): the picture as a dot matrix in the theme's
   colours, like the weather icons. Spotify has no video for a track in its public API (the "Canvas"
   loops are private), so the moving picture is made here:
   - a new track scans in line by line behind a bright scan line;
   - while it plays, a bright band sweeps down the dots every few seconds; paused, the dots dim and stand still.
   A dot's size and brightness follow the cover's lightness; the lightest parts take the reading colour (--lit),
   the rest the frame colour (--ink). No cover (a local file, some podcasts) or one that won't load: a record's
   grooves, drawn from the track's id, so each track still has its own picture.
   It only draws while W-02 is on screen at full height, so the TV spends nothing on it otherwise.

   cover.show(item, playing) after each Spotify poll; the canvas is #aud-cover (layout.js). */
var cover = (function () {
  'use strict';
  var N = 36, FRAME_MS = 60, SCAN_MS = 1400, SWEEP_MS = 5200;
  var key = '', cells = null, playing = false, scanAt = 0, timer = 0, img = null;

  function canvas() { return document.getElementById('aud-cover'); }
  function onScreen() {
    var p = window.layout && layout.panel('TV');
    return !!p && p.classList.contains('full') && p.classList.contains('rows') && !p.classList.contains('off-roll') && !document.hidden;
  }

  // The cover's lightness, N x N, 0 to 1.
  function sample(im) {
    var c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = N;
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, N, N);
    var px = g.getImageData(0, 0, N, N).data, out = new Float32Array(N * N);
    for (var i = 0; i < N * N; i++) {
      var l = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
      out[i] = Math.pow(l, 0.8);
    }
    return stretch(out);
  }
  // Spread the lightness over the whole range, so dark covers still show their shapes.
  function stretch(a) {
    var lo = 1, hi = 0;
    for (var i = 0; i < a.length; i++) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); }
    var d = Math.max(0.2, hi - lo);
    for (i = 0; i < a.length; i++) a[i] = (a[i] - lo) / d;
    return a;
  }
  // No cover: a record's grooves and label, seeded by the track.
  function grooves(seedStr) {
    var seed = 7;
    for (var c = 0; c < seedStr.length; c++) seed = (seed * 31 + seedStr.charCodeAt(c)) >>> 0;
    var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    var f = 1.6 + rnd() * 1.4, ph = rnd() * 6.28, lab = 0.22 + rnd() * 0.1, out = new Float32Array(N * N);
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var dx = (x + 0.5) / N - 0.5, dy = (y + 0.5) / N - 0.5, r = Math.sqrt(dx * dx + dy * dy) * 2, v;
      if (r > 0.98) v = 0;
      else if (r < 0.06) v = 0;
      else if (r < lab) v = 0.85;
      else v = 0.25 + 0.3 * Math.abs(Math.sin(r * f * 18 + ph)) + (Math.atan2(dy, dx) > 0.5 && Math.atan2(dy, dx) < 1.3 ? 0.35 : 0);
      out[y * N + x] = v;
    }
    return out;
  }

  function rgb(name, cs) { return cs.getPropertyValue(name).trim(); }
  function draw(now) {
    var cv = canvas();
    if (!cv || !cells) return;
    var g = cv.getContext('2d'), W = cv.width, s = W / N, cs = getComputedStyle(document.documentElement);
    var ink = rgb('--ink-rgb', cs), lit = rgb('--lit-rgb', cs), hot = rgb('--hot-rgb', cs);
    var scan = Math.min(1, (now - scanAt) / SCAN_MS), scanRow = scan * N;
    var band = playing && scan >= 1 ? ((now - scanAt - SCAN_MS) % SWEEP_MS) / SWEEP_MS * (N + 12) - 6 : -99;
    var dim = playing ? 1 : 0.55;
    g.clearRect(0, 0, W, W);
    for (var y = 0; y < N; y++) {
      if (y > scanRow) break;
      var near = Math.max(0, 1 - Math.abs(y - band) / 5); // the sweeping band
      for (var x = 0; x < N; x++) {
        var l = cells[y * N + x], b = Math.min(1, l + near * 0.35);
        var r = s * (0.12 + 0.36 * b);
        var col = b > 0.8 ? lit : ink, a = (0.18 + 0.82 * b) * dim;
        g.fillStyle = 'rgba(' + col + ',' + a.toFixed(3) + ')';
        g.beginPath(); g.arc((x + 0.5) * s, (y + 0.5) * s, r, 0, 6.2832); g.fill();
      }
    }
    if (scan < 1) { // the scan line
      g.fillStyle = 'rgba(' + hot + ',.85)';
      g.fillRect(0, scanRow * s - 2, W, 3);
      g.fillStyle = 'rgba(' + ink + ',.25)';
      g.fillRect(0, scanRow * s - 14, W, 12);
    }
  }
  function loop() {
    clearInterval(timer);
    timer = setInterval(function () { if (onScreen()) draw(Date.now()); }, FRAME_MS);
  }

  function show(item, isPlaying) {
    playing = !!isPlaying;
    if (!item) return;
    var imgs = (item.album && item.album.images) || item.images || [];
    var url = imgs.length ? (imgs[1] || imgs[0]).url : ''; // about 300 px is plenty for 36 x 36 dots
    var k = (item.id || item.name) + '|' + url;
    if (k === key) return;
    key = k;
    var fallback = function () { if (key === k) { cells = grooves(item.id || item.name || 'x'); scanAt = Date.now(); } };
    if (!url) { fallback(); return; }
    img = new Image();
    img.crossOrigin = 'anonymous'; // i.scdn.co allows it, so the dots can be read
    img.onload = function () {
      if (key !== k) return;
      try { cells = sample(img); scanAt = Date.now(); } catch (e) { fallback(); }
    };
    img.onerror = fallback;
    img.src = url;
  }

  loop();
  return { show: show };
})();
