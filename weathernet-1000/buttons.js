/* The button row at the bottom (#17): every action is a button you move to and press, on any remote.

   ▼ moves into the row, ◀ ▶ pick a button, OK presses it, ▲ or Back leaves; after 15 s without a key it lets go
   by itself. The other direct keys still work outside the row: ◀ ▶ the 7-day card, OK refresh, Play.
   SETTINGS opens the Settings screen (settings.js). A mouse click or a tap presses a button too (#14, #26). */
'use strict';
var buttons = (function () {
  var row = document.querySelector('.btn-row');
  var list = row.querySelector('.btn-list'), hint = row.querySelector('.btn-hint');
  var focus = -1, idle = 0, busy = false;

  // The buttons for the moment: the music button follows what plays, the audio one the Spotify link.
  function items() {
    var linked = DEMO || link.stored(), here = !DEMO && onTv() && music.playing;
    var b = [{ id: 'ref', label: 'REFRESH', run: function () { log('MANUAL REFRESH'); load(); } }];
    if (linked) b.push(here ? { id: 'play', label: 'PAUSE', run: playHere } : { id: 'play', label: 'PLAY ON TERMINAL', run: playHere });
    else if (link.state !== 'no-client') b.push(linkSkipped() ? { id: 'aud', label: 'WAKE AUDIO', run: toggleLinkSkip } : { id: 'aud', label: 'SKIP AUDIO', run: toggleLinkSkip });
    if (linked) b.push({ id: 'ost', label: 'OST', run: function () { settings.open('albums'); } }); // the soundtracks (app.js); short: six buttons in one row
    b.push({ id: 'radio', label: 'RADIO', run: function () { radio.open(); } }); // radio.js (#45)
    b.push({ id: 'set', label: 'SETTINGS', run: function () { settings.open(); } }); // settings.js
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
    // In the row only its own keys (the channel hint comes back on leaving); on touch only the swipes (#14).
    // Kept short: the wide letterings (CLASSIC, SENTINEL) leave the hint little room beside four bigger buttons (#40).
    hint.textContent = radio.hint() || (focus >= 0 && !(window.touch && touch.on) ? '◀ ▶ PICK · OK PRESS · ▲ BACK' :
      ((window.touch && touch.on) ? '' : '▼ CONTROLS   ') + (window.channels ? channels.hint() : '')); // channels.js (#13)
    fitHint();
  }

  // Up to six buttons, and wide letterings (CLASSIC, SENTINEL), leave less room (#45): the words go one by one, the keys stay.
  var SHORTER = [['▼ CONTROLS   ', '▼ '], [' PICK', ''], [' MORE', ''], [' PRESS', ''], [' TUNE', ''], [/(CH ▲▼) .* · (▲ \S+)$/, '$1 · $2'], [' · ▲', ' ▲']];
  function fitHint() {
    for (var i = 0; i < SHORTER.length && hint.scrollWidth > hint.clientWidth; i++) hint.textContent = hint.textContent.replace(SHORTER[i][0], SHORTER[i][1]);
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
      if (b.id === 'exit' || b.id === 'set' || b.id === 'radio' || b.id === 'ost') leave(); else poke();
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

  /* ---------- keys ---------- */
  window.addEventListener('keydown', function (e) {
    // the popup, Settings, the loader and the switch-off keep their keys
    if (places.isOpen() || settings.isOpen() || (window.boot && !boot.done()) || document.body.className === 'crt-off') return;
    var k = e.keyCode;
    if (k === 427 || k === 428 || k === 33 || k === 34) return; // CH ▲ ▼ (and Page Up / Down) change channels, in the row too
    var inRow = focus >= 0;
    if (!inRow && k !== 40) return; // outside the row ▼ is ours; ▲ expands the top view (channels.js)
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!inRow) { enter(); return; }
    poke();
    if (k === 37) focus = Math.max(0, focus - 1);
    else if (k === 39) focus = Math.min(shown.length - 1, focus + 1);
    else if (k === 13) { press(focus); return; }
    else if (k === 38 || k === 10009) { leave(); return; }
    paint();
  }, true);

  paint();
  setInterval(paint, 1000); // the buttons follow the state (music, login)
  return { paint: paint, enter: enter, leave: leave, active: function () { return focus >= 0; } };
})();
