/* Dev helpers for the browser preview, added to the page by dev/server.py only. Never part of the TV build.
   Live reload, remote keys on the keyboard, ?reset, and a quick loader after a live reload. */
(function () {
  'use strict';

  // Tells app.js it runs locally: the Spotify player is named "WeatherNet 1000 (dev)" and never takes
  // the sound from the TV by itself (press Play for that). ?sound makes it take the sound like the TV does.
  window.WN_DEV = { sound: /[?&]sound\b/.test(location.search) };

  // ?reset: forget everything the app stored (location, Spotify logins, settings), then drop the flag
  // so the next reload keeps the new data.
  if (/[?&]reset\b/.test(location.search)) {
    try { localStorage.clear(); } catch (e) { /* storage blocked */ }
    var q = location.search.replace(/([?&])reset\b(=[^&]*)?&?/, '$1').replace(/[?&]$/, '');
    history.replaceState(null, '', location.pathname + q + location.hash);
    console.info('[dev] stored app data cleared');
  }

  // ?noip: pretend the internet-address position services are unreachable (tests the position popup).
  if (/[?&]noip\b/.test(location.search)) {
    var xopen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, url) {
      var a = Array.prototype.slice.call(arguments);
      if (/ipapi\.co|ipwho\.is/.test(String(url))) a[1] = 'http://127.0.0.1:9/noip';
      return xopen.apply(this, a);
    };
    console.info('[dev] position services blocked');
  }

  // After a live reload, skip the loader show (boot.js reads this flag). A full manual reload still shows it.
  try {
    if (sessionStorage.getItem('wn_dev_fastboot')) {
      sessionStorage.removeItem('wn_dev_fastboot');
      window.WN_DEV_FASTBOOT = true;
    }
  } catch (e) { /* storage blocked */ }

  // Remote keys on the keyboard. Arrows and Enter already send the remote's codes.
  var KEYS = { Escape: 10009, Backspace: 10009, ' ': 10252, '1': 403, '2': 404, '3': 405, '4': 406 };
  window.addEventListener('keydown', function (e) {
    if (e.wnDev || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target;
    var field = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || (window.places && places.isOpen()) || (window.stations && stations.isOpen()); // the position and station popups type too
    if (field && e.key !== 'Escape') return; // typing stays typing; Esc still works as Back
    var code = KEYS[e.key];
    if (!code) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    var ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'keyCode', { value: code });
    Object.defineProperty(ev, 'which', { value: code });
    ev.wnDev = true;
    (t || document).dispatchEvent(ev);
  }, true);

  // Live reload: styles swap in place, anything else reloads.
  function swapStyles() {
    Array.prototype.forEach.call(document.querySelectorAll('link[rel=stylesheet]'), function (old) {
      var u = new URL(old.href);
      if (u.origin !== location.origin) return; // leave web fonts alone
      u.searchParams.set('v', Date.now());
      var next = old.cloneNode();
      next.href = u.href;
      next.onload = next.onerror = function () { if (old.parentNode) old.parentNode.removeChild(old); };
      old.parentNode.insertBefore(next, old.nextSibling); // the old sheet stays until the new one is in: no flash
    });
  }

  var bootId = null;
  var events = new EventSource('/__dev/events');
  events.addEventListener('hello', function (e) {
    if (bootId && bootId !== e.data) location.reload(); // server restarted: files may have changed meanwhile
    bootId = e.data;
  });
  events.onmessage = function (e) {
    var m = JSON.parse(e.data);
    if (m.kind === 'css') { swapStyles(); console.info('[dev] styles updated: ' + m.files.join(', ')); return; }
    var bootChanged = m.files.some(function (f) { return /(^|\/)boot\.[a-z]+$/.test(f); });
    try { if (!bootChanged) sessionStorage.setItem('wn_dev_fastboot', '1'); } catch (err) { /* storage blocked */ }
    location.reload();
  };
})();
