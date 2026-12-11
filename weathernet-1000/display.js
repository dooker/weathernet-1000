/* Display (#25, #10): the theme and the screen flicker, picked in Settings › Display and kept on the TV.

   Loaded in <head>, before anything paints: the saved theme is a class on <html> (theme-classic, theme-red,
   theme-green, theme-yellow) from the first frame of the loader, so a green start never flashes red.
   style.css and boot.css hold each theme's colours, lettering and frames; voice() holds its words for the
   loader and a few console lines. Nothing stored, or a theme this version doesn't know: classic.

   Flicker, like an old tube: a soft dark band rolls down the screen every 9 s, and every 8 to 25 s the
   picture stutters for a third of a second (dips to about 35 % darker). Both are CSS animations on overlays
   (opacity and transform only, cheap on the TV); the stutter never runs while the loader does. Off stops
   both and the scanlines' own small flicker. On unless turned off.

   Glitch (with the flicker, from the ESC site's logo): every 25 to 70 s the whole screen breaks up for about
   0.7 s: horizontal slices shift sideways, the picture splits into the theme's two tones and blurs, in
   7 to 12 stuttering frames, then snaps back. Sometimes it hits twice in a row. An SVG filter on #stage,
   driven frame by frame from here; never while the loader runs, switched off with the flicker. */
'use strict';
var display = (function () {
  var THEMES = [
    { id: 'classic', name: 'CLASSIC', tag: 'CREAM ON RED',
      info: 'THE ORIGINAL CONSOLE: RED FRAMES AND LINES, CREAM AND SILVER READINGS.' },
    { id: 'red', name: 'SENTINEL', tag: 'RED AND YELLOW',
      info: 'A COLD MACHINE NETWORK WATCHING THE SKY. RED AND YELLOW, HARD GLOW, TARGETING FRAMES.' },
    { id: 'green', name: 'BUNKER', tag: 'GREEN AND RED',
      info: 'A CHEERFUL 50S-FUTURE TERMINAL IN A SHELTER. GREEN PHOSPHOR WITH RED READINGS, ROUNDED SCREENS, GOOD NEWS ONLY.' },
    { id: 'yellow', name: 'BBS', tag: 'YELLOW AND GREEN',
      info: 'A 90S OFFICE TERMINAL DIALLED IN AT 2400 BAUD. YELLOW BOXES, GREEN READINGS, BLOCK LETTERS.' }
  ];
  var KEY = 'wn_theme', FKEY = 'wn_flicker';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage full or blocked */ } }
  function find(id) { for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i]; return THEMES[0]; }

  var theme = find(get(KEY)), flick = get(FKEY) !== '0';
  var root = document.documentElement;
  function apply() {
    var keep = root.className.split(/\s+/).filter(function (c) { return c && !/^theme-|^flicker-off$/.test(c); });
    root.className = keep.concat(['theme-' + theme.id], flick ? [] : ['flicker-off']).join(' ');
  }
  apply();

  function setTheme(id) {
    theme = find(id);
    put(KEY, theme.id);
    apply();
    if (window.log) log('THEME: ' + theme.name);
    if (window.redraw) redraw(); // app.js: the console's own words follow the theme
  }
  function setFlicker(on) { flick = !!on; put(FKEY, flick ? '1' : '0'); apply(); }

  /* ---------- flicker ---------- */
  var over = null;
  function next() { setTimeout(blink, 8000 + Math.random() * 17000); }
  function blink() {
    if (flick && over && !(window.boot && !boot.done())) {
      over.classList.remove('go'); void over.offsetWidth; over.classList.add('go');
    }
    next();
  }
  document.addEventListener('DOMContentLoaded', function () {
    over = document.createElement('div');
    over.className = 'flick';
    var roll = document.createElement('div');
    roll.className = 'roll';
    var st = document.getElementById('stage');
    if (st) { st.appendChild(roll); st.appendChild(over); }
    next();
    glitchSetup();
  });

  /* ---------- glitch ---------- */
  var gx = null, stage = null;
  function rand(a, b) { return a + Math.random() * (b - a); }
  function glitchSetup() {
    stage = document.getElementById('stage');
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true'); svg.style.position = 'absolute';
    svg.innerHTML =
      '<defs><filter id="glitch" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
      '<feTurbulence id="gl-noise" type="fractalNoise" baseFrequency="0 0.06" numOctaves="1" seed="1" result="noise"/>' +
      '<feColorMatrix in="noise" type="matrix" values="3 0 0 0 -1  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="slices"/>' +
      '<feComponentTransfer in="slices" result="bands"><feFuncR type="discrete" tableValues="0.05 0.3 0.5 0.5 0.5 0.5 0.7 0.95"/></feComponentTransfer>' +
      '<feDisplacementMap id="gl-disp" in="SourceGraphic" in2="bands" scale="0" xChannelSelector="R" yChannelSelector="G" result="shifted"/>' +
      '<feFlood id="gl-c1" flood-color="#ff003c" result="c1"/>' +
      '<feComposite in="c1" in2="shifted" operator="in" result="c1Shape"/>' +
      '<feOffset id="gl-o1" in="c1Shape" dx="0" dy="0" result="c1Off"/>' +
      '<feFlood id="gl-c2" flood-color="#ffe2a3" result="c2"/>' +
      '<feComposite in="c2" in2="shifted" operator="in" result="c2Shape"/>' +
      '<feOffset id="gl-o2" in="c2Shape" dx="0" dy="0" result="c2Off"/>' +
      '<feMerge result="split"><feMergeNode in="c1Off"/><feMergeNode in="c2Off"/><feMergeNode in="shifted"/></feMerge>' +
      '<feGaussianBlur id="gl-blur" in="split" stdDeviation="0.01 0.01" result="soft"/>' +
      '<feOffset id="gl-nudge" in="soft" dx="0" dy="0"/>' +
      '</filter></defs>';
    document.body.appendChild(svg);
    gx = {};
    ['noise', 'disp', 'c1', 'c2', 'o1', 'o2', 'blur', 'nudge'].forEach(function (k) { gx[k] = document.getElementById('gl-' + k); });
    glitchLater(rand(25000, 70000));
  }
  var bursting = false;
  function glitchLater(ms) { setTimeout(function () { glitchBurst(false); }, ms); }
  // k is this frame's strength, 0 to 1. The split colours are the theme's two tones.
  function glitchFrame(k) {
    var split = rand(3, 12) * k;
    gx.noise.setAttribute('seed', Math.floor(rand(1, 999)));
    gx.noise.setAttribute('baseFrequency', '0 ' + rand(0.006, 0.04).toFixed(3));
    gx.disp.setAttribute('scale', (rand(20, 70) * k).toFixed(1));
    gx.o1.setAttribute('dx', (-split).toFixed(1));
    gx.o1.setAttribute('dy', (rand(-2, 2) * k).toFixed(1));
    gx.o2.setAttribute('dx', split.toFixed(1));
    gx.blur.setAttribute('stdDeviation', Math.max(rand(0.4, 2.2) * k, 0.01).toFixed(2) + ' ' + Math.max(rand(0, 0.8) * k, 0.01).toFixed(2));
    gx.nudge.setAttribute('dx', (rand(-8, 8) * k).toFixed(1));
    stage.classList.add('glitching');
  }
  function glitchClear() { stage.classList.remove('glitching'); }
  function glitchBurst(byHand) { // byHand: display.glitch(), one burst outside the timer
    if (bursting) return byHand || glitchLater(rand(25000, 70000));
    var quiet = !flick || !stage || document.hidden || (window.boot && !boot.done()) ||
      document.body.classList.contains('crt-off') ||
      (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (quiet) return byHand || glitchLater(rand(25000, 70000));
    var css = getComputedStyle(document.documentElement);
    gx.c1.setAttribute('flood-color', css.getPropertyValue('--ink').trim() || '#ff3322');
    gx.c2.setAttribute('flood-color', css.getPropertyValue('--lit').trim() || '#ffe2a3');
    var frames = Math.floor(rand(7, 13)), i = 0;
    bursting = true;
    (function step() {
      if (i === frames) {
        glitchClear(); bursting = false;
        if (byHand) return;
        // now and then it stutters and hits a second time straight away
        return glitchLater(Math.random() < 0.25 ? rand(250, 700) : rand(25000, 70000));
      }
      var fade = 1 - (i / frames) * 0.6, k = Math.random() < 0.2 ? 0 : rand(0.4, 1) * fade;
      i++;
      if (k) glitchFrame(k); else glitchClear();
      setTimeout(step, rand(45, 95));
    })();
  }

  /* ---------- each theme's voice ----------
     Only what differs from the classic words (boot.js and app.js keep those). */
  var VOICE = {
    red: {
      subtitle: 'Autonomous sky surveillance grid',
      online: ['SENTINEL', 'ACTIVE'],
      handover: 'Transferring control to the WeatherNet 1000 console',
      msgOk: 'Target sky acquired. Human forecasting is no longer required.',
      msgFail: 'Target sky acquired. Weather uplink lost: retry from the console.',
      phases: ['Cold front', 'Acquiring targets', 'Storm front locked', 'Sky-aware'],
      foot: ['Human forecaster: tolerated', 'Human forecaster: terminated'],
      locating: 'ACQUIRING TARGET',
      uplink: 'UPLINK SPOTIFY', steps: ['SCAN THE GLYPH WITH YOUR HANDHELD', 'AUTHENTICATE WITH SPOTIFY COMMAND', 'AUDIO FEED IS CAPTURED HERE']
    },
    green: {
      subtitle: 'Your friendly shelter weather service!',
      online: ['ALL CLEAR', 'CITIZEN!'],
      handover: 'Please proceed calmly to the WeatherNet 1000 console',
      msgOk: 'Good news, citizen! Today\'s sky has been inspected and approved.',
      msgFail: 'Good news, citizen! The weather uplink is resting. Try again from the console.',
      log: [
        [0, 'SHELTER-NET WEATHER TERMINAL MODEL 1000', 'faint'], [.01, 'Good morning, citizen!', 'ok'], [.03, 'Warming up vacuum tubes'],
        [.06, 'Barometer reports: probably fine', 'ok'], [.09, 'Polishing the rain gauge', 'ok'], [.13, 'Shaking hands with Open-Meteo', 'ok'],
        [.18, 'Unscrambling friendly sky signals'], [.22, 'Signals are friendly', 'ok'], [.27, 'Raising the antenna mast'],
        [.33, 'Calling weather satellites'], [.44, 'Surface visits remaining this year: 2', 'faint'],
        [.5, 'Calibrating optimism', 'ok'], [.55, 'Pressure is falling. Stay positive!', 'warn'], [.62, 'Recounting the clouds'],
        [.68, 'Classifying storm as minor inconvenience', 'warn'], [.74, 'Supervisor approves the forecast', 'ok'], [.8, 'Weather balloons inflated', 'ok'],
        [.87, 'Umbrella reserves checked', 'ok'], [.95, 'Forecast ready for distribution', 'warn'], [.99, 'ALL CLEAR, CITIZEN!', 'warn']],
      subs: ['Vacuum tube weather model', 'Wind vane array', 'Antenna mast', 'Friendly satellites', 'Weather balloons', 'Optimism index'],
      phases: ['Morning broadcast', 'Raising the antenna', 'Storm drill', 'All clear'],
      foot: ['Shelter morale: excellent', 'Shelter morale: mandatory'],
      locating: 'FINDING YOUR SHELTER',
      uplink: 'MUSIC FOR MORALE', steps: ['POINT YOUR HANDHELD AT THE GLYPH', 'SIGN IN WITH SPOTIFY, CITIZEN', 'CHEERFUL MUSIC PLAYS RIGHT HERE']
    },
    yellow: {
      subtitle: 'WEATHERNET BBS · 2400 BAUD · NODE 1',
      online: ['ACCESS', 'GRANTED'],
      handover: 'Press any key... loading WEATHER.EXE',
      msgOk: 'CONNECT 2400. Forecast downloaded, 0 errors.',
      msgFail: 'NO CARRIER. Weather uplink lost: retry from the console.',
      log: [
        [0, 'WEATHERNET BIOS (C) 1994 v4.11', 'faint'], [.01, 'Memory test 640K', 'ok'], [.03, 'C:\\> CD \\WEATHER'],
        [.06, 'Loading HIMEM.SYS', 'ok'], [.09, 'Loading MOUSE.COM', 'ok'], [.13, 'ATDT OPEN-METEO', 'ok'],
        [.18, 'Negotiating 2400 baud'], [.22, 'CONNECT 2400', 'ok'], [.27, 'Downloading RADAR.ZIP'],
        [.33, 'Polling weather satellites'], [.44, 'Sysop is away from keyboard', 'faint'],
        [.5, 'Unzipping isobars', 'ok'], [.55, 'Pressure falling: abort, retry, fail?', 'warn'], [.62, 'Retrying'],
        [.68, 'Bad sector in cloud cover', 'warn'], [.74, 'Running SCANDISK on the sky', 'ok'], [.8, 'Weather balloons launched', 'ok'],
        [.87, 'Storm cells loaded high', 'ok'], [.95, 'Forecast ready: WEATHER.TXT', 'warn'], [.99, 'ACCESS GRANTED', 'warn']],
      subs: ['WEATHER.EXE', 'WINDS.DAT', 'RADAR.ZIP', 'SATLINK.COM', 'BALLOON.BAT', 'STORM.SYS'],
      phases: ['Dialling', 'Handshaking', 'Downloading', 'Connected'],
      foot: ['Sysop: available', 'Sysop: away'],
      locating: 'DIALLING',
      uplink: 'UPLINK SPOTIFY', steps: ['SCAN THE GLYPH WITH YOUR HANDHELD', 'LOG ON TO SPOTIFY', 'AUDIO STREAMS IN AT 2400 BAUD']
    }
  };
  function voice() { return VOICE[theme.id] || {}; }

  return {
    themes: function () { return THEMES; },
    theme: function () { return theme; },
    setTheme: setTheme,
    flicker: function () { return flick; },
    setFlicker: setFlicker,
    glitch: function () { if (gx) glitchBurst(true); }, // for trying it out (DevTools)
    voice: voice
  };
})();
