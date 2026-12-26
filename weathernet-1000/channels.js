/* The view roller (#13; decided 2026-12-12, all seven views kept 2026-12-14): CH ▲ ▼ move the views one per press, like a roller.

   The views sit on one loop (layout.js ROLLER, top to bottom): … SEI, ORB, AUR, RAD, AIR, MET, AUD … Two show at
   a time, top and bottom; MET and AUD are home. CH ▲: the top view rolls down into the bottom slot, the bottom one
   rolls out under it, and the view above comes in at the top (MET, AUD → AIR, MET → RAD, AIR …). CH ▼ rolls the
   other way. Back rolls home first; Back at home switches off as before.

   Keys: the remote's CH ▲ ▼ (ChannelUp 427, ChannelDown 428, registered so the TV doesn't keep them for its own
   channels), and Page Up / Page Down on a keyboard (fn ▲ / fn ▼ on a Mac). ?top=RAD in the address starts with
   that view on top (for trying it out). A roll takes 450 ms and moves only transforms, cheap on the TV; a press
   during a roll waits for it.

   ▲ on the console (outside the button row) expands the top view to full height: it grows down over the bottom
   slot while the bottom view rolls out. ▲ again or Back shrinks it back. While a view is full, CH ▲ ▼ flip to the
   next view at full height (the roller moves one view, the bottom slot stays away). Live views draw again for the
   new size (live.js); MET and AUD just get a taller panel for now.

   The old-TV channel change (#41): a burst of static and the views' names on screen, only on a jump: Back to
   home, and ▲ opening a full view. Plain CH presses stay instant. It follows Settings › Display › SCREEN GLITCH
   (display.js), and never runs with reduced motion. */
'use strict';
var channels = (function () {
  var order = layout.roller, n = order.length, cur = layout.home, STEP = layout.step, ROLL_MS = 450;
  var NAMES = { TV: 'AUD' }; // a view's tag where it differs from its id
  var FULL_H = layout.fullHeight, HALF_H = layout.slots[0].h, FULL_STEP = FULL_H + 2 * layout.pad; // a full roll leaves the box
  var rolling = false, queued = 0, full = false;
  var EASE = 'cubic-bezier(.35, .1, .25, 1)';
  try { tizen.tvinputdevice.registerKey('ChannelUp'); tizen.tvinputdevice.registerKey('ChannelDown'); } catch (e) { /* browser */ }

  function idx(k) { return ((k % n) + n) % n; }
  function name(id) { return NAMES[id] || id; }
  function top() { return order[cur]; }
  function bottom() { return order[idx(cur + 1)]; }
  function label() { return full ? name(top()) : name(top()) + ' · ' + name(bottom()); }
  function hint() { // touch.js (#14): swipes and a double tap instead of keys
    if (window.touch && touch.on) return 'SWIPE ▲▼ ' + label() + (full ? ' · 2× TAP BACK' : ' · 2× TAP FULL');
    return 'CH ▲▼ ' + label() + (full ? ' · ▲ BACK' : ' · ▲ FULL');
  }
  function panel(id) { return layout.panel(id); }
  function place(id, k, animate) {
    var el = panel(id);
    el.style.transition = animate ? 'transform ' + ROLL_MS + 'ms ' + EASE : 'none';
    el.style.transform = 'translateY(' + k * (full ? FULL_STEP : STEP) + 'px)';
  }
  function size(id, h, animate) { // a panel's height: half (a slot) or full (both slots)
    var el = panel(id);
    el.style.transition = animate ? 'height ' + ROLL_MS + 'ms ' + EASE : 'none';
    el.style.height = h + 'px';
    el.classList.toggle('full', h === FULL_H);
  }
  // W-02 draws its full-height parts (cover, details, queue) on the next poll; this draws them now.
  function musicNow() { if (top() === 'TV' && typeof renderMusic === 'function') renderMusic(); }
  function done(fn) { setTimeout(function () { fn(); rolling = false; musicNow(); warmNext(); if (window.buttons) buttons.paint(); if (queued) { var q = queued; queued = 0; roll(q); } }, ROLL_MS + 30); }

  // ▲: the top view grows over the bottom slot; the bottom view rolls out under it.
  function expand() {
    if (rolling || full) return;
    rolling = true;
    var t = top(), b = bottom();
    size(t, FULL_H, true);
    live.refit(t);
    place(b, 2, true);
    full = true;
    jumped();
    done(function () { panel(b).classList.add('off-roll'); live.hide(b); });
    log('FULL VIEW: ' + name(t), true);
  }
  function collapse() {
    if (rolling || !full) return;
    rolling = true;
    full = false;
    var t = top(), b = bottom(), bp = panel(b);
    size(t, HALF_H, true);
    live.refit(t);
    place(b, 2, false); bp.classList.remove('off-roll'); live.show(b);
    void bp.offsetWidth;
    place(b, 1, true);
    done(function () {});
    log('ON SCREEN: ' + label(), true);
  }
  // CH while full: the next view slides in at full height, the shown one slides out.
  function rollFull(dir) {
    rolling = true;
    var from = cur, to = idx(cur + dir), enter = order[to], leave = order[from], e = panel(enter);
    cur = to;
    size(enter, FULL_H, false);
    place(enter, dir < 0 ? -1 : 1, false);
    e.classList.remove('off-roll');
    live.show(enter);
    void e.offsetWidth;
    place(enter, 0, true); place(leave, dir < 0 ? 1 : -1, true);
    done(function () { panel(leave).classList.add('off-roll'); live.hide(leave); size(leave, HALF_H, false); });
    log('FULL VIEW: ' + name(enter), true);
  }

  // dir -1: CH ▲ (a view comes in at the top), +1: CH ▼ (a view comes in at the bottom)
  function roll(dir) {
    if (rolling) { queued = dir; return; }
    if (full) { rollFull(dir); return; }
    var from = cur, to = idx(cur + dir), enter, stay, leave, kIn, kStay, kOut;
    if (dir < 0) { enter = order[to]; stay = order[from]; leave = order[idx(from + 1)]; kIn = [-1, 0]; kStay = 1; kOut = 2; }
    else { enter = order[idx(from + 2)]; stay = order[idx(from + 1)]; leave = order[from]; kIn = [2, 1]; kStay = 0; kOut = -1; }
    rolling = true;
    cur = to;
    var e = panel(enter);
    place(enter, kIn[0], false);
    e.classList.remove('off-roll');
    live.show(enter);
    void e.offsetWidth; // start the entering panel from outside the box before it moves
    [enter, stay, leave].forEach(function (id) { panel(id).classList.add('rolling'); });
    place(enter, kIn[1], true); place(stay, kStay, true); place(leave, kOut, true);
    setTimeout(function () {
      panel(leave).classList.add('off-roll');
      live.hide(leave);
      [enter, stay, leave].forEach(function (id) { panel(id).classList.remove('rolling'); });
      rolling = false;
      warmNext();
      if (queued) { var q = queued; queued = 0; roll(q); }
    }, ROLL_MS + 30);
    log('ON SCREEN: ' + label(), true);
    if (window.buttons) buttons.paint();
  }

  // The views just above and below the screen load ahead, so the next roll shows data, not ACQUIRING SIGNAL.
  function warmNext() { live.warm(order[idx(cur - 1)]); live.warm(order[idx(cur + (full ? 1 : 2))]); }

  // Straight to a place on the loop, without rolling past every view in between (Back home, ?top=).
  function jump(to) {
    if (full) { size(top(), HALF_H, false); full = false; }
    order.forEach(function (id) { panel(id).classList.add('off-roll'); live.hide(id); });
    cur = idx(to);
    place(top(), 0, false); place(bottom(), 1, false);
    [top(), bottom()].forEach(function (id) { panel(id).classList.remove('off-roll'); live.show(id); });
    warmNext();
    if (window.buttons) buttons.paint();
  }

  window.addEventListener('keydown', function (e) {
    if ((window.boot && !boot.done()) || document.body.className === 'crt-off') return;
    if ((window.places && places.isOpen()) || (window.settings && settings.isOpen())) return;
    var k = e.keyCode, dir = (k === 427 || k === 33) ? -1 : (k === 428 || k === 34) ? 1 : 0;
    if (dir) { e.preventDefault(); e.stopImmediatePropagation(); roll(dir); return; }
    if (k === 38) { e.preventDefault(); e.stopImmediatePropagation(); if (full) collapse(); else expand(); return; } // ▲ (buttons.js keeps it inside the row)
    if (k === 10009 && full) { e.preventDefault(); e.stopImmediatePropagation(); collapse(); return; }
    if (k === 10009 && cur !== layout.home) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (idx(cur + 1) === layout.home) roll(1); else if (idx(cur - 1) === layout.home) roll(-1);
      else { jump(layout.home); log('ON SCREEN: ' + label(), true); }
      jumped(name(order[layout.home]) + ' · ' + name(order[idx(layout.home + 1)])); // home, even if the roll waits
    }
  }, true);

  /* ---------- #41: the old-TV channel change, on a jump ---------- */
  var stage = document.getElementById('stage'), osd = null, noise = null, osdTimer = 0, staticTimer = 0;
  function jumped(text) {
    var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (window.display && display.glitchOn() && !calm) burst(text || label());
  }
  function burst(text) {
    if (!osd) {
      osd = document.createElement('div'); osd.className = 'ch-osd'; stage.appendChild(osd);
      noise = document.createElement('canvas'); noise.className = 'ch-static'; noise.width = 240; noise.height = 135; stage.appendChild(noise);
    }
    var g = noise.getContext('2d'), img = g.createImageData(noise.width, noise.height), d = img.data, f = 0;
    function frame() { for (var i = 0; i < d.length; i += 4) { var v = Math.random() * 255 | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } g.putImageData(img, 0, 0); }
    clearInterval(staticTimer);
    noise.classList.add('on'); frame();
    staticTimer = setInterval(function () { if (++f >= 4) { clearInterval(staticTimer); noise.classList.remove('on'); } else frame(); }, 60);
    osd.textContent = text; osd.classList.add('on');
    clearTimeout(osdTimer); osdTimer = setTimeout(function () { osd.classList.remove('on'); }, 2000);
  }

  var m = /[?&]top=([A-Za-z]+)/.exec(location.search), at = m ? order.indexOf(m[1].toUpperCase() === 'AUD' ? 'TV' : m[1].toUpperCase()) : -1;
  if (at >= 0 && at !== layout.home) jump(at);
  else setTimeout(warmNext, 5000); // home: the neighbours load once the console has settled

  return { roll: roll, jump: jump, expand: expand, collapse: collapse, label: label, hint: hint, top: top, bottom: bottom,
    isFull: function () { return full; } };
})();
