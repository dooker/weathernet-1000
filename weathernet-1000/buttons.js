/* Example: the legend at the bottom becomes buttons you move to and press (#17), and SETTINGS opens a
   Settings screen (#11). Only with ?buttons.

   Button row: ▼ moves into it, ◀ ▶ pick a button, OK presses it, ▲ or Back leaves; after 15 s without a key
   it lets go by itself. Outside the row ▲ does nothing (POSITION lives in Settings now); the other direct keys
   still work (◀ ▶ 7-day, OK refresh, Play).

   Settings: ▲ ▼ move, OK or ▶ opens, ◀ or Back goes one step back (a page, then the console). POSITION opens
   the position popup; its Back, or a picked place, returns to Settings on the same row. AUDIO is a page of
   its own for the Spotify login.

   A mouse click or a tap presses a button or a row too (#14, #26). */
'use strict';
var buttons = (function () {
  if (!/[?&]buttons\b/.test(location.search)) return null;
  document.getElementById('stage').classList.add('btn-mode');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  /* ---------- the button row ---------- */
  var row = document.createElement('nav');
  row.className = 'btn-row';
  row.innerHTML = '<span class="btn-hint"></span><span class="btn-list"></span>';
  document.querySelector('.footer').replaceWith(row);
  var list = row.querySelector('.btn-list'), hint = row.querySelector('.btn-hint');
  var focus = -1, idle = 0, busy = false;

  // The buttons for the moment: the music button follows what plays, the audio one the Spotify link.
  function items() {
    var linked = DEMO || link.stored(), here = !DEMO && onTv() && music.playing;
    var b = [{ id: 'ref', label: 'REFRESH', run: function () { log('MANUAL REFRESH'); load(); } }];
    if (linked) b.push(here ? { id: 'play', label: 'PAUSE', run: playHere } : { id: 'play', label: 'PLAY ON TERMINAL', run: playHere });
    else if (link.state !== 'no-client') b.push(linkSkipped() ? { id: 'aud', label: 'WAKE AUDIO', run: toggleLinkSkip } : { id: 'aud', label: 'SKIP AUDIO', run: toggleLinkSkip });
    b.push({ id: 'set', label: 'SETTINGS', run: function () { settings.open(); } });
    b.push({ id: 'exit', label: 'EXIT', run: switchOff });
    return b;
  }

  var shown = [];
  function paint() {
    var b = items();
    if (b.map(function (x) { return x.label; }).join() !== shown.map(function (x) { return x.label; }).join()) {
      list.innerHTML = b.map(function (x, i) { return '<button class="btn" data-i="' + i + '">[ ' + x.label + ' ]</button>'; }).join('');
    }
    shown = b;
    if (focus >= shown.length) focus = shown.length - 1;
    [].forEach.call(list.children, function (el, i) { el.classList.toggle('on', i === focus); });
    row.classList.toggle('active', focus >= 0);
    hint.textContent = focus >= 0 ? '◀ ▶ PICK · OK PRESS · ▲ BACK' : '▼ CONTROLS';
  }

  function enter() { focus = 0; poke(); paint(); }
  function leave() { focus = -1; clearTimeout(idle); paint(); }
  function poke() { clearTimeout(idle); idle = setTimeout(leave, 15000); }

  // Pressed: the block dips 2 px and flashes for 150 ms, then the action runs.
  function press(i) {
    var b = shown[i], el = list.children[i];
    if (!b || busy) return;
    busy = true;
    el.classList.add('hit');
    setTimeout(function () {
      el.classList.remove('hit');
      busy = false;
      if (b.id === 'exit' || b.id === 'set') leave(); else poke();
      b.run();
      paint();
    }, 150);
  }

  list.addEventListener('click', function (e) {
    var t = e.target.closest('.btn');
    if (!t) return;
    focus = +t.getAttribute('data-i');
    paint();
    press(focus);
  });

  /* ---------- Settings ---------- */
  var settings = (function () {
    var wrap = null, page = 'main', sel = 0, confirm = null, pressing = false;

    function placeText() { return state.place ? placeName(state.place) : 'NOT SET'; }
    function accountText() {
      if (DEMO) return 'DEMO';
      var s = link.stored();
      if (s) return s.name || 'SPOTIFY';
      return linkSkipped() ? 'DORMANT' : 'NOT LINKED';
    }

    // Each row: id, label, value, info (the text on the right), run; info rows (kind 'info') can't be picked.
    function rows() {
      if (page === 'main') return [
        { id: 'pos', label: 'POSITION', value: placeText(), go: true,
          info: 'WHERE THE FORECAST IS FOR. OK OPENS THE POSITION PANEL: TYPE A TOWN, DISTRICT OR STREET, OR PICK A SAVED PLACE. ITS BACK KEY RETURNS HERE.',
          run: openPosition },
        { id: 'aud', label: 'AUDIO', value: accountText(), go: true,
          info: 'THE SPOTIFY UPLINK: WHICH ACCOUNT THIS TERMINAL LISTENS TO, SWITCH IT, UNLINK IT, OR RUN SILENT.',
          run: function () { page = 'audio'; sel = 0; paint(); } },
        { id: 'dsp', label: 'DISPLAY', value: 'SOON', off: true,
          info: 'SCREEN FLICKER ON OR OFF (#10) AND THEMES: SKYNET RED, FALLOUT GREEN, 90S TERMINAL YELLOW (#25). NOT BUILT YET.' },
        { id: 'back', label: '◀ BACK', value: '', info: 'BACK TO THE CONSOLE.', run: close }
      ];
      // AUDIO
      var s = link.stored(), r = [{ id: 'acc', label: 'ACCOUNT', value: accountText(), kind: 'info' }];
      if (DEMO) {
        r.push({ id: 'demo', label: 'DEMO MODE', value: 'NO LOGIN', off: true, info: 'THE DEMO PLAYS MADE-UP SONGS; THERE IS NO SPOTIFY LOGIN TO CHANGE.' });
      } else if (s) {
        r.push({ id: 'switch', label: 'SWITCH ACCOUNT', value: '', confirm: 'FORGET ' + accountText() + ' AND SHOW A NEW GLYPH?',
          info: 'FORGETS ' + accountText() + ' ON THIS TERMINAL AND SHOWS A NEW GLYPH IN W-02. SCAN IT WITH THE OTHER ACCOUNT\'S HANDHELD.',
          run: function () { unlink(false); close(); } });
        r.push({ id: 'unlink', label: 'UNLINK', value: '', confirm: 'FORGET ' + accountText() + ' AND RUN SILENT?',
          info: 'FORGETS ' + accountText() + ' ON THIS TERMINAL. NO GLYPH, NO AUDIO: WEATHER ONLY UNTIL YOU LINK AGAIN.',
          run: function () { unlink(true); sel = 0; paint(); } });
      } else if (link.state === 'no-client') {
        r.push({ id: 'nocl', label: 'LINK ACCOUNT', value: 'NO CLIENT ID', off: true, info: 'NO SPOTIFY APP WAS BUILT IN AT INSTALL. SET SPOTIFY_CLIENT_ID AND DEPLOY AGAIN.' });
      } else {
        r.push({ id: 'link', label: 'LINK ACCOUNT', value: '',
          info: 'SHOWS THE GLYPH IN W-02. SCAN IT WITH YOUR HANDHELD AND AUTHENTICATE WITH SPOTIFY.',
          run: function () { if (linkSkipped()) toggleLinkSkip(); else newLinkCode(); close(); } });
        r.push({ id: 'glyph', label: 'GLYPH ON SCREEN', value: linkSkipped() ? 'HIDDEN' : 'SHOWN',
          info: linkSkipped() ? 'THE AUDIO SUBSYSTEM IS DORMANT. OK SHOWS THE GLYPH AGAIN.' : 'OK HIDES THE GLYPH: WEATHER ONLY, NO AUDIO.',
          run: function () { toggleLinkSkip(); paint(); } });
      }
      r.push({ id: 'back', label: '◀ BACK', value: '', info: 'BACK TO SETTINGS.', run: function () { page = 'main'; sel = 1; paint(); } });
      return r;
    }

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
        onPick: function (p) { setPlace(p); back(); },
        onBack: back
      });
      function back() { wrap.classList.remove('away'); paint(); }
    }

    function selectable(r) { return r.kind !== 'info'; }
    function fix(d) { // keep the focus on a row that can be picked
      var r = rows();
      if (sel >= r.length) sel = r.length - 1;
      while (r[sel] && !selectable(r[sel])) sel += d || 1;
      if (sel >= r.length) { sel = r.length - 1; while (sel > 0 && !selectable(r[sel])) sel--; }
    }

    // The box is made once (it fades in); paint() only fills in its title, rows, info and key hints.
    function paint() {
      if (!wrap || pressing) return;
      fix();
      var r = rows(), cur = r[sel];
      var q = function (s) { return wrap.querySelector(s); };
      q('.ptitle').textContent = page === 'main' ? 'Settings' : 'Settings › Audio';
      q('.set-list').innerHTML = r.map(function (x, i) {
              return '<div class="set-row' + (i === sel ? ' on' : '') + (x.off ? ' off' : '') + (x.kind === 'info' ? ' info' : '') +
                (x.id === 'back' ? ' back' : '') + '" data-i="' + i + '">' +
                '<span class="k">' + esc(x.label) + '</span><span class="v">' + esc(x.value) + '</span>' +
                '<span class="go">' + (x.go ? '▶' : '') + '</span></div>';
      }).join('');
      q('.set-info').innerHTML = confirm && cur && confirm === cur.id ?
        '<b class="warn">' + esc(cur.confirm) + '</b><span>OK: CONFIRM · BACK: CANCEL</span>' :
        '<span>' + esc(cur ? cur.info || '' : '') + '</span>';
      q('.pl-keys').innerHTML = '▲ ▼ Move &nbsp;·&nbsp; OK Open &nbsp;·&nbsp; Back ' + (page === 'main' ? 'to the console' : 'to settings');
    }

    function run() {
      var r = rows()[sel];
      if (!r || r.off || !r.run) return;
      if (r.confirm && confirm !== r.id) { confirm = r.id; paint(); return; } // ask first: forgetting a login can't be undone
      confirm = null;
      var el = wrap.querySelector('.set-row.on');
      if (el) el.classList.add('hit');
      pressing = true;
      setTimeout(function () { pressing = false; r.run(); paint(); }, 150);
    }
    function back() {
      if (confirm) { confirm = null; paint(); return; }
      if (page !== 'main') { page = 'main'; sel = 1; paint(); return; }
      close();
    }
    function move(d) {
      confirm = null;
      var r = rows(), i = sel + d;
      while (r[i] && !selectable(r[i])) i += d;
      if (r[i]) sel = i;
      paint();
    }

    function open() {
      if (wrap) return;
      page = 'main'; sel = 0; confirm = null;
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
        if (!t || t.classList.contains('info')) return;
        var i = +t.getAttribute('data-i');
        if (pressing) return;
        if (i !== sel) { sel = i; confirm = null; paint(); }
        run();
      });
      paint();
    }
    function close() {
      if (!wrap) return;
      wrap.parentNode.removeChild(wrap);
      wrap = null;
      paint();
    }
    function key(k) {
      if (k === 38) move(-1);
      else if (k === 40) move(1);
      else if (k === 13 || k === 39) run();
      else if (k === 37 || k === 10009) back();
    }
    return {
      open: open, close: close, key: key, paint: paint,
      isOpen: function () { return !!wrap && !wrap.classList.contains('away'); }
    };
  })();

  /* ---------- keys ---------- */
  window.addEventListener('keydown', function (e) {
    if (places.isOpen() || document.body.className === 'crt-off') return; // the popup and the switch-off keep their keys
    var k = e.keyCode;
    if (settings.isOpen()) {
      if (k === 415 || k === 19 || k === 10252) return; // the Play keys still work
      e.stopImmediatePropagation(); e.preventDefault();
      settings.key(k);
      return;
    }
    var inRow = focus >= 0;
    if (!inRow && k !== 40 && k !== 38) return; // outside the row ▼ and ▲ are ours
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!inRow && k === 38) return; // ▲ no longer opens the position popup: Settings › Position does
    if (!inRow) { enter(); return; }
    poke();
    if (k === 37) focus = Math.max(0, focus - 1);
    else if (k === 39) focus = Math.min(shown.length - 1, focus + 1);
    else if (k === 13) { press(focus); return; }
    else if (k === 38 || k === 10009) { leave(); return; }
    paint();
  }, true);

  paint();
  setInterval(function () { paint(); settings.paint(); }, 1000); // the buttons and Settings follow the state
  return { paint: paint, enter: enter, leave: leave, settings: settings };
})();
