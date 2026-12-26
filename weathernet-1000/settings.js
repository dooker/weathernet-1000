/* Settings (#11): opened with SETTINGS in the button row (buttons.js). Nothing personal is built into the app;
   this is where the viewer changes what it asked for and remembered.

   Pages, each a list of rows: ▲ ▼ move, OK or ▶ opens or runs, ◀ or Back goes one page back (the console from
   the first). The page you come back to keeps its focused row.
   - POSITION opens the position popup (places.js); its Back, or a picked place, returns here.
   - PLACES: the saved places (#6). One opens a page to use it or remove it; the place in use can't be removed.
   - AUDIO: the Spotify login (#8): switch account, unlink, glyph on or off.
   - SOUNDTRACKS: official game albums (app.js); one starts on this TV. OST in the button row opens it directly.
   - RADIO: the saved stations (#45), radio.js. One opens a page to play it or remove it.
   - DISPLAY: theme (#25) and screen flicker (#10), from display.js; both change at once and are kept.
   Rows that forget something ask first. A mouse click or a tap picks and runs a row too. */
'use strict';
var settings = (function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  var wrap = null, stack = [], confirm = null, pressing = false, openedAt = 0;
  function top() { return stack[stack.length - 1]; }

  function placeText() { return state.place ? placeName(state.place) : 'NOT SET'; }
  function accountText() {
    if (DEMO) return 'DEMO';
    var s = link.stored();
    if (s) return s.name || 'SPOTIFY';
    return linkSkipped() ? 'DORMANT' : 'NOT LINKED';
  }
  function same(a, b) { return !!a && !!b && a.lat.toFixed(2) === b.lat.toFixed(2) && a.lon.toFixed(2) === b.lon.toFixed(2); }
  function inUse(p) { return same(p, state.place); }
  function savedPlace(id) { return places.saved().filter(function (p) { return p.id === id; })[0]; }

  function go(page, arg) { confirm = null; stack.push({ page: page, arg: arg, sel: 0 }); paint(); }
  function back() {
    if (confirm) { confirm = null; paint(); return; }
    if (stack.length > 1) { stack.pop(); paint(); return; }
    close();
  }

  /* ---------- the pages ----------
     A row: id, label, value, info (the text on the right), run, go (shows ▶), off (dimmed, does nothing),
     kind 'info' (can't be picked), confirm (asked before run). */
  var PAGES = {
    main: { title: 'Settings', rows: function () {
      var n = places.saved().length;
      return [
        { id: 'pos', label: 'POSITION', value: placeText(), go: true, run: openPosition,
          info: 'WHERE THE FORECAST IS FOR. OK OPENS THE POSITION PANEL: TYPE A TOWN, DISTRICT OR STREET. ITS BACK KEY RETURNS HERE.' },
        { id: 'places', label: 'PLACES', value: n ? n + ' SAVED' : 'NONE SAVED', go: true, run: function () { go('places'); },
          info: 'THE PLACES YOU PICKED BEFORE, UP TO 8. USE ONE AGAIN, OR REMOVE THE ONES YOU NO LONGER NEED.' },
        { id: 'aud', label: 'AUDIO', value: accountText(), go: true, run: function () { go('audio'); },
          info: 'THE SPOTIFY UPLINK: WHICH ACCOUNT THIS TERMINAL LISTENS TO, SWITCH IT, UNLINK IT, OR RUN SILENT.' },
        { id: 'radio', label: 'RADIO', value: radio.land().name + (radio.saved().length ? ' · ' + radio.saved().length + ' SAVED' : ''), go: true, run: function () { go('radio'); },
          info: 'ONLINE RADIO: NO LOGIN, APART FROM SPOTIFY. THE COUNTRY ON THE DIAL, AND ITS SAVED STATIONS, UP TO ' + radio.max + ' FOR EACH COUNTRY.' },
        { id: 'dsp', label: 'DISPLAY', value: display.theme().name, go: true, run: function () { go('display'); },
          info: 'THE THEME: COLOURS, LETTERING, FRAMES AND VOICE. AND THE SCREEN\'S FLICKER AND GLITCHES.' },
        { id: 'back', label: '◀ BACK', info: 'BACK TO THE CONSOLE.', run: close }
      ];
    } },

    places: { title: 'Settings › Places', compact: true, rows: function () {
      var list = places.saved();
      var r = list.length ? list.map(function (p) {
        return { id: p.id, label: p.name, value: inUse(p) ? '● IN USE' : '', go: true, run: function () { go('place', p.id); },
          info: placesLabel(p) + '. OK: USE IT OR REMOVE IT.' };
      }) : [{ id: 'none', label: 'NO SAVED PLACES', kind: 'info' }];
      if (!list.length) r.push({ id: 'pos', label: 'SET POSITION', go: true, run: openPosition,
        info: 'A PLACE YOU PICK IN THE POSITION PANEL IS SAVED HERE.' });
      r.push({ id: 'back', label: '◀ BACK', info: 'BACK TO SETTINGS.', run: back });
      return r;
    } },

    place: { title: function (id) { var p = savedPlace(id); return 'Settings › Places › ' + (p ? p.name : ''); }, rows: function (id) {
      var p = savedPlace(id);
      if (!p) return [{ id: 'gone', label: 'REMOVED', kind: 'info' }, { id: 'back', label: '◀ BACK', info: 'BACK TO PLACES.', run: back }];
      var used = inUse(p);
      return [
        { id: 'where', label: 'WHERE', value: placesLabel(p), kind: 'info' },
        { id: 'use', label: 'USE THIS PLACE', value: used ? '● IN USE' : '', off: used,
          info: used ? 'THE FORECAST IS ALREADY FOR ' + p.name.toUpperCase() + '.' : 'THE FORECAST SWITCHES TO ' + p.name.toUpperCase() + '.',
          run: function () { setPlace(places.save(p)); back(); } },
        { id: 'rm', label: 'REMOVE', off: used, confirm: 'REMOVE ' + p.name.toUpperCase() + ' FROM THE SAVED PLACES?',
          info: used ? 'THE PLACE IN USE STAYS. USE ANOTHER PLACE FIRST, THEN REMOVE THIS ONE.' : 'FORGETS ' + p.name.toUpperCase() + ' ON THIS TERMINAL.',
          run: function () { if (places.remove(p.id)) log('PLACE REMOVED: ' + p.name.toUpperCase()); back(); } },
        { id: 'back', label: '◀ BACK', info: 'BACK TO PLACES.', run: back }
      ];
    } },

    audio: { title: 'Settings › Audio', rows: function () {
      var s = link.stored(), r = [{ id: 'acc', label: 'ACCOUNT', value: accountText(), kind: 'info' }];
      if (DEMO) {
        r.push({ id: 'demo', label: 'DEMO MODE', value: 'NO LOGIN', off: true, info: 'THE DEMO PLAYS MADE-UP SONGS; THERE IS NO SPOTIFY LOGIN TO CHANGE.' });
      } else if (s) {
        r.push({ id: 'switch', label: 'SWITCH ACCOUNT', confirm: 'FORGET ' + accountText() + ' AND SHOW A NEW GLYPH?',
          info: 'FORGETS ' + accountText() + ' ON THIS TERMINAL AND SHOWS A NEW GLYPH IN W-02. SCAN IT WITH THE OTHER ACCOUNT\'S HANDHELD.',
          run: function () { unlink(false); close(); } });
        r.push({ id: 'unlink', label: 'UNLINK', confirm: 'FORGET ' + accountText() + ' AND RUN SILENT?',
          info: 'FORGETS ' + accountText() + ' ON THIS TERMINAL. NO GLYPH, NO AUDIO: WEATHER ONLY UNTIL YOU LINK AGAIN.',
          run: function () { unlink(true); top().sel = 0; } });
      } else if (link.state === 'no-client') {
        r.push({ id: 'nocl', label: 'LINK ACCOUNT', value: 'NO CLIENT ID', off: true, info: 'NO SPOTIFY APP WAS BUILT IN AT INSTALL. SET SPOTIFY_CLIENT_ID AND DEPLOY AGAIN.' });
      } else {
        r.push({ id: 'link', label: 'LINK ACCOUNT',
          info: 'SHOWS THE GLYPH IN W-02. SCAN IT WITH YOUR HANDHELD AND AUTHENTICATE WITH SPOTIFY.',
          run: function () { if (linkSkipped()) toggleLinkSkip(); else newLinkCode(); close(); } });
        r.push({ id: 'glyph', label: 'GLYPH ON SCREEN', value: linkSkipped() ? 'HIDDEN' : 'SHOWN',
          info: linkSkipped() ? 'THE AUDIO SUBSYSTEM IS DORMANT. OK SHOWS THE GLYPH AGAIN.' : 'OK HIDES THE GLYPH: WEATHER ONLY, NO AUDIO.',
          run: toggleLinkSkip });
      }
      if (s || !DEMO) r.push({ id: 'ost', label: 'SOUNDTRACKS', value: s ? SOUNDTRACKS.length + ' ALBUMS' : 'LINK FIRST', go: !!s, off: !s, run: function () { go('albums'); },
        info: s ? 'THE WITCHER 3 AND DIABLO: THE OFFICIAL ALBUMS, PLAYED ON THIS TERMINAL.' : 'THE WITCHER 3 AND DIABLO ALBUMS PLAY THROUGH SPOTIFY. LINK AN ACCOUNT FIRST.' });
      r.push({ id: 'back', label: '◀ BACK', info: 'BACK TO SETTINGS.', run: back });
      return r;
    } },

    albums: { title: 'Soundtracks', compact: true, rows: function () {
      return SOUNDTRACKS.map(function (a) {
        var here = albumHere(a);
        return { id: a.id, label: a.name, value: here ? (music.playing ? '● PLAYING' : 'PAUSED') : a.game, run: function () { close(); if (layout.panel('TV').classList.contains('off-roll')) channels.jump(layout.home); playAlbum(a); },
          info: a.long + ', THE OFFICIAL SOUNDTRACK. ' + a.size + '. ' + (here ? (music.playing ? 'IT IS PLAYING IN W-02.' : 'OK GOES ON WHERE IT STOPPED.') : 'OK PLAYS IT IN W-02.') };
      }).concat([{ id: 'back', label: '◀ BACK', info: stack.length > 1 ? 'BACK TO AUDIO.' : 'BACK TO THE CONSOLE.', run: back }]);
    } },

    radio: { title: 'Settings › Radio', compact: true, rows: function () {
      var r = radio.saved().map(function (s) {
        var now = radio.current();
        return { id: s.id, label: s.name, value: now && now.id === s.id && radio.status() === 'on' ? '● ON AIR' : '', go: true, run: function () { go('station', s.id); },
          info: [s.tags, s.country].filter(Boolean).join(' · ').toUpperCase() + '. OK: PLAY IT OR REMOVE IT.' };
      });
      if (!r.length) r.push({ id: 'none', label: 'NO SAVED STATIONS', kind: 'info' });
      r.unshift({ id: 'land', label: 'COUNTRY', value: radio.land().name, go: true, run: function () { openStations('land'); },
        info: 'WHICH COUNTRY\'S STATIONS ARE ON THE DIAL. IT STAYS UNTIL YOU PICK ANOTHER; THE WEATHER KEEPS ITS OWN PLACE. EACH COUNTRY KEEPS ITS OWN SAVED STATIONS.' });
      r.push({ id: 'find', label: 'FIND STATION', go: true, run: function () { openStations(); }, info: 'SEARCH BY NAME, GENRE OR COUNTRY. ▶ ON A STATION SAVES IT, OK PLAYS IT.' });
      r.push({ id: 'back', label: '◀ BACK', info: 'BACK TO SETTINGS.', run: back });
      return r;
    } },

    station: { title: function (id) { var s = savedStation(id); return 'Settings › Radio › ' + (s ? s.name : ''); }, rows: function (id) {
      var s = savedStation(id);
      if (!s) return [{ id: 'gone', label: 'REMOVED', kind: 'info' }, { id: 'back', label: '◀ BACK', info: 'BACK TO RADIO.', run: back }];
      return [
        { id: 'what', label: 'STATION', value: [s.tags, s.country].filter(Boolean).join(' · ').toUpperCase(), kind: 'info' },
        { id: 'play', label: 'PLAY', info: 'TUNES THE RADIO TO ' + s.name.toUpperCase() + ' AND SHOWS THE DIAL.', run: function () { close(); radio.open(); radio.stop(); radio.play(s); } },
        { id: 'rm', label: 'REMOVE', confirm: 'REMOVE ' + s.name.toUpperCase() + ' FROM THE SAVED STATIONS?',
          info: 'FORGETS ' + s.name.toUpperCase() + ' ON THIS TERMINAL.', run: function () { radio.toggleSave(s); back(); } },
        { id: 'back', label: '◀ BACK', info: 'BACK TO RADIO.', run: back }
      ];
    } },

    display: { title: 'Settings › Display', rows: function () {
      var f = display.flicker(), g = display.glitchOn(), steady = display.steady();
      return [
        { id: 'theme', label: 'THEME', value: display.theme().name, go: true, run: function () { go('theme'); },
          info: 'SIX LOOKS FOR THE WHOLE TERMINAL, THE LOADER INCLUDED. KEPT ON THIS TERMINAL.' },
        steady ? { id: 'flick', label: 'SCREEN FLICKER', value: 'NONE IN ' + display.theme().name, off: true,
          info: 'THIS THEME KEEPS A STEADY PICTURE: NO FLICKER. THE SETTING COMES BACK WITH ANY OTHER THEME.' } :
        { id: 'flick', label: 'SCREEN FLICKER', value: f ? 'ON' : 'OFF', run: function () { display.setFlicker(!f); },
          info: f ? 'LIKE AN OLD TUBE: A BAND ROLLS DOWN AND THE PICTURE STUTTERS NOW AND THEN. OK TURNS IT OFF.' : 'A STEADY PICTURE. OK BRINGS THE FLICKER BACK.' },
        steady ? { id: 'glitch', label: 'SCREEN GLITCH', value: 'NONE IN ' + display.theme().name, off: true,
          info: 'THIS THEME KEEPS A STEADY PICTURE: NO GLITCHES.' } :
        { id: 'glitch', label: 'SCREEN GLITCH', value: g ? 'ON' : 'OFF', run: function () { display.setGlitch(!g); },
          info: (g ? 'EVERY FEW MINUTES THE SCREEN BREAKS UP FOR A MOMENT. ANY KEY ENDS IT AT ONCE. OK TURNS IT OFF'
            : 'NO GLITCHES. OK TURNS THEM ON') + ' IN ' + display.theme().name + '; EACH THEME KEEPS ITS OWN.' },
        { id: 'back', label: '◀ BACK', info: 'BACK TO SETTINGS.', run: back }
      ];
    } },

    theme: { title: 'Settings › Display › Theme', rows: function () {
      var now = display.theme().id;
      return display.themes().map(function (t) {
        return { id: t.id, label: t.name, value: t.id === now ? '● IN USE' : t.tag, info: t.info,
          run: function () { display.setTheme(t.id); } };
      }).concat([{ id: 'back', label: '◀ BACK', info: 'BACK TO DISPLAY.', run: back }]);
    } }
  };
  function placesLabel(p) { return (p.name + (p.area ? ', ' + p.area : '')).toUpperCase(); }

  // Forget the login. silent: also hide the glyph (weather only).
  function unlink(silent) {
    log('UPLINK SEVERED · ' + accountText() + ' FORGOTTEN');
    link.forget(); link.stop(); link.state = null;
    music.token = null; music.item = null; music.lastId = null; music.status = 'idle';
    resetSpeaker();
    if (silent) localStorage.setItem('sp_skip', '1'); else localStorage.removeItem('sp_skip');
    askForLink('idle');
  }

  function openPosition() {
    wrap.classList.add('away'); // Settings waits behind the popup
    places.open({
      current: state.place, crumb: 'Settings › Position', backTo: 'settings',
      onPick: function (p) { setPlace(p); again(); },
      onBack: again
    });
    function again() { if (wrap) { wrap.classList.remove('away'); paint(); } }
  }

  function savedStation(id) { return radio.saved().filter(function (s) { return s.id === id; })[0]; }
  function openStations(mode) {
    wrap.classList.add('away');
    stations.open({ mode: mode, crumb: 'Settings › Radio › ' + (mode === 'land' ? 'Country' : 'Find station'), backTo: 'settings', onClose: function () { if (wrap) { wrap.classList.remove('away'); paint(); } } });
  }

  function rows() { var t = top(); return PAGES[t.page].rows(t.arg); }
  function selectable(r) { return r.kind !== 'info'; }
  function fix() { // keep the focus on a row that can be picked
    var r = rows(), t = top();
    if (t.sel >= r.length) t.sel = r.length - 1;
    while (r[t.sel] && !selectable(r[t.sel])) t.sel++;
    if (t.sel >= r.length) { t.sel = r.length - 1; while (t.sel > 0 && !selectable(r[t.sel])) t.sel--; }
  }

  // The box is made once (it fades in); paint() only fills in its title, rows, info and key hints.
  function paint() {
    if (!wrap || pressing) return;
    fix();
    var t = top(), pg = PAGES[t.page], r = rows(), cur = r[t.sel];
    var q = function (s) { return wrap.querySelector(s); };
    q('.ptitle').textContent = typeof pg.title === 'function' ? pg.title(t.arg) : pg.title;
    q('.set-list').className = 'set-list' + (pg.compact ? ' compact' : '') + (r.length > 9 ? ' tight' : '') + (r.length > 10 ? ' tighter' : '');
    q('.set-list').innerHTML = r.map(function (x, i) {
      return '<div class="set-row' + (i === t.sel ? ' on' : '') + (x.off ? ' off' : '') + (x.kind === 'info' ? ' info' : '') +
        (x.id === 'back' ? ' back' : '') + '" data-i="' + i + '">' +
        '<span class="k">' + esc(x.label) + '</span><span class="v">' + esc(x.value || '') + '</span>' +
        '<span class="go">' + (x.go ? '▶' : '') + '</span></div>';
    }).join('');
    q('.set-info').innerHTML = confirm && cur && confirm === cur.id ?
      '<b class="warn">' + esc(cur.confirm) + '</b><span>OK: CONFIRM · BACK: CANCEL</span>' :
      '<span>' + esc(cur ? cur.info || '' : '') + '</span>';
    q('.pl-keys').innerHTML = ((window.touch && touch.on) ? 'Tap a row &nbsp;·&nbsp; Swipe down ' : '▲ ▼ Move &nbsp;·&nbsp; OK Open &nbsp;·&nbsp; Back ') +
      (stack.length > 1 ? 'one page' : 'to the console');
  }

  function run() {
    var r = rows()[top().sel];
    if (!r || r.off || !r.run) return;
    if (r.confirm && confirm !== r.id) { confirm = r.id; paint(); return; } // ask first: it can't be undone
    confirm = null;
    var el = wrap.querySelector('.set-row.on');
    if (el) el.classList.add('hit');
    pressing = true;
    setTimeout(function () { pressing = false; if (wrap) { r.run(); paint(); } }, 150); // the press shows, then the row runs
  }
  function move(d) {
    confirm = null;
    var r = rows(), i = top().sel + d;
    while (r[i] && !selectable(r[i])) i += d;
    if (r[i]) top().sel = i;
    paint();
  }

  function open(page) { // page: straight to that one; its Back closes
    if (wrap) return;
    stack = [{ page: page || 'main', sel: 0 }]; confirm = null; openedAt = Date.now();
    wrap = document.createElement('div');
    wrap.className = 'pl set';
    wrap.innerHTML =
      '<section class="panel pl-box set-box">' +
        '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>' +
        '<div class="ph"><span class="pid">SYS</span><span class="ptitle"></span><span class="ruler"></span><span class="ptag">CFG</span></div>' +
        '<div class="set-cols"><div class="set-list"></div><div class="set-info"></div></div>' +
        '<div class="pl-keys"></div>' +
      '</section>';
    document.getElementById('stage').appendChild(wrap);
    wrap.addEventListener('click', function (e) {
      var t = e.target.closest('.set-row');
      if (!t || t.classList.contains('info') || pressing) return;
      var i = +t.getAttribute('data-i');
      if (i !== top().sel) { top().sel = i; confirm = null; paint(); }
      run();
    });
    paint();
  }
  function close() {
    if (!wrap) return;
    wrap.parentNode.removeChild(wrap);
    wrap = null;
    if (window.buttons) buttons.paint();
  }
  function isOpen() { return !!wrap && !wrap.classList.contains('away'); }

  window.addEventListener('keydown', function (e) {
    if (!isOpen() || places.isOpen()) return;
    var k = e.keyCode;
    if (k === 415 || k === 19 || k === 10252) return; // the Play keys still work
    e.stopImmediatePropagation(); e.preventDefault();
    // one row at a time: keys wait while a press runs, and a held OK from the SETTINGS button doesn't run a row
    if (pressing || Date.now() - openedAt < 400) return;
    if (k === 38) move(-1);
    else if (k === 40) move(1);
    else if (k === 13 || k === 39) run();
    else if (k === 37 || k === 10009) back();
  }, true);

  setInterval(paint, 1000); // follows the state (login, place, music)
  return { open: open, close: close, paint: paint, isOpen: isOpen };
})();
