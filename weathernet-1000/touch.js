/* Touch (#14): the console on a tablet or phone, by swiping and tapping.

   A swipe becomes the remote key it stands for, sent through the same key handlers as the remote, so every
   screen behaves the same way by touch:
   - ◀ ▶ on the 7-DAY OUTLOOK card steps the days (← →).
   - ▲ ▼ on the views rolls them, like CH ▲ ▼ (#13): a swipe up brings the next view in at the bottom.
   - ◀ ▶ on the radio's dial tunes (#45); a tap on a station there plays it.
   - Down on the position panel or Settings closes it, like Back.
   Taps: the buttons, Settings rows, the position panel's keys and matches take a tap (their own click handlers);
   the place name in W-01 opens the position panel; a double tap on the views opens the top one full, or shrinks it.
   A tap on W-02 is OK while it asks for OK (sound blocked, account refused #38, a dead glyph: app.js wantsOk).

   A portrait phone shows only a prompt to turn it sideways: the console is a 16:9 TV screen.
   Only where touch is the main pointer (html.touch): never on the TV (window.tizen), and a laptop with a
   touchscreen and a mouse keeps the remote's words. */
'use strict';
var touch = (function () {
  var on = !window.tizen && !!window.matchMedia && matchMedia('(pointer: coarse)').matches;
  if (!on) return { on: false };
  document.documentElement.classList.add('touch');

  var rot = document.createElement('div');
  rot.className = 'rotate';
  rot.innerHTML = '<b>↻</b><span>TURN YOUR HANDHELD SIDEWAYS</span><small>THE TERMINAL NEEDS A WIDE SCREEN</small>';
  document.body.appendChild(rot);
  // The device's own orientation: the page's fixed 1920 × 1080 viewport makes CSS's orientation query always landscape.
  function turned() {
    var o = screen.orientation && screen.orientation.type;
    document.documentElement.classList.toggle('portrait', o ? /portrait/.test(o) : screen.height > screen.width);
  }
  turned();
  window.addEventListener('resize', turned);
  window.addEventListener('orientationchange', turned);

  // A remote key, through every key handler (window capture first, then app.js on document). A tapped
  // button leaves the button row focused (buttons.js): let go of it first, or the row would take the key.
  function key(code) {
    if (window.buttons) buttons.leave();
    if (code !== 37 && code !== 39) radio.leave(); // the radio's dial holds the keys too (#45)
    var e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'keyCode', { get: function () { return code; } });
    document.body.dispatchEvent(e);
  }
  function busy() { return (window.boot && !boot.done()) || document.body.classList.contains('crt-off'); }
  function popup() { return (window.places && places.isOpen()) || (window.settings && settings.isOpen()) || stations.isOpen(); }
  function inside(el, sel) { return !!(el && el.closest && el.closest(sel)); }

  var start = null, lastTap = 0, lastX = 0, lastY = 0;
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { start = null; return; }
    var t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, at: Date.now(), el: e.target };
  }, { passive: true });

  document.addEventListener('touchend', function (e) {
    if (!start || busy()) { start = null; return; }
    var t = e.changedTouches[0], s = start, dx = t.clientX - s.x, dy = t.clientY - s.y;
    start = null;
    var adx = Math.abs(dx), ady = Math.abs(dy), quick = Date.now() - s.at < 800;
    var min = Math.min(window.innerWidth, window.innerHeight) * 0.08; // about 8 % of the screen
    if (quick && Math.max(adx, ady) > min) { // a swipe
      if (popup()) { if (dy > 0 && ady > adx * 1.5) key(10009); return; } // down closes, like Back
      if (adx > ady * 1.5 && inside(s.el, '.carousel')) { key(dx < 0 ? 39 : 37); return; } // the next day comes from the right
      if (adx > ady * 1.5 && inside(s.el, '.fm-dial')) { radio.step(dx < 0 ? 1 : -1); return; } // radio (#45)
      if (ady > adx * 1.5 && !inside(s.el, '.side-col') && !inside(s.el, '.btn-row')) key(dy < 0 ? 428 : 427);
      return;
    }
    if (adx > 12 || ady > 12 || popup()) return; // a drag that wasn't a swipe; popups take their taps as clicks
    // a tap
    if (inside(s.el, '#place')) { setTimeout(openPosition, 350); return; } // after the tap's own click, so it can't land in the panel
    if (inside(s.el, '.side-col') || inside(s.el, '.btn-row')) return;
    if (inside(s.el, '.fm-st') || inside(s.el, '.fm-acts') || inside(s.el, '.fm-lists')) return; // their own clicks (radio.js)
    if (inside(s.el, '.view-tv') && typeof wantsOk === 'function' && wantsOk()) { key(13); return; }
    var now = Date.now(), near = Math.abs(t.clientX - lastX) < 60 && Math.abs(t.clientY - lastY) < 60;
    if (now - lastTap < 350 && near) { lastTap = 0; key(38); return; } // double tap: ▲ (full view, or back)
    lastTap = now; lastX = t.clientX; lastY = t.clientY;
  }, { passive: true });

  function openPosition() {
    if (!window.places || popup()) return;
    places.open({ current: state.place, crumb: 'Set position', onPick: setPlace });
  }

  if (window.buttons) buttons.paint(); // the hints in touch words
  return { on: true, key: key };
})();
