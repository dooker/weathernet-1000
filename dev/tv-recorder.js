/* Recorder for the TV app: run it in the app on the TV to catch problems that take hours to show up.
   ./debug.sh weathernet-1000, then: python3 -I cdp_eval.py "$(cat dev/tv-recorder.js)"
   Read it with: python3 -I cdp_eval.py "JSON.stringify(__diag)"  (also kept in localStorage wn_diag;
   the run before is in wn_diag_prev). Dev only: the app itself never loads this file. */
(function () {
  if (window.__diag) return 'already installed, ' + window.__diag.length + ' entries';
  try { var prev = localStorage.getItem('wn_diag'); if (prev) localStorage.setItem('wn_diag_prev', prev); } catch (err) {}
  var D = window.__diag = [];
  function rec(kind, data) {
    var e = { t: new Date().toTimeString().slice(0, 8), k: kind, d: data };
    D.push(e);
    if (D.length > 600) D.shift();
    try { localStorage.setItem('wn_diag', JSON.stringify(D.slice(-300))); } catch (err) {}
  }
  window.__rec = rec;
  rec('install', { status: music.status, speaker: speaker.state });

  // the app's own log lines
  var origLog = window.log;
  window.log = function (msg) { rec('log', String(msg)); return origLog.apply(this, arguments); };

  // failed or unusual requests
  var open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = m + ' ' + String(u).replace(/\?.*/, ''); this.__t0 = Date.now(); return open.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    var x = this;
    x.addEventListener('loadend', function () {
      var ms = Date.now() - x.__t0;
      if (x.status === 0 || x.status >= 300 || ms > 5000) rec('xhr', { u: x.__u, s: x.status, ms: ms });
    });
    x.addEventListener('timeout', function () { rec('xhr-timeout', x.__u); });
    return send.apply(this, arguments);
  };

  // TV speaker (Web Playback SDK) events
  var p = speaker.player;
  if (p) {
    ['ready', 'not_ready', 'autoplay_failed', 'playback_error', 'initialization_error', 'authentication_error', 'account_error']
      .forEach(function (ev) { p.addListener(ev, function (e) { rec('sdk:' + ev, e && (e.message || e.device_id || '')); }); });
    var lastPaused = null;
    p.addListener('player_state_changed', function (s) {
      var paused = s ? s.paused : 'null';
      if (paused !== lastPaused) { lastPaused = paused; rec('sdk:state', { paused: paused, track: s && s.track_window && s.track_window.current_track && s.track_window.current_track.name }); }
    });
  }

  // page and network events
  document.addEventListener('visibilitychange', function () { rec('visibility', document.hidden ? 'hidden' : 'visible'); });
  window.addEventListener('online', function () { rec('net', 'online'); });
  window.addEventListener('offline', function () { rec('net', 'offline'); });

  // heartbeat: what the app believes, and whether timers were paused (a gap over 90 s)
  var last = Date.now();
  setInterval(function () {
    var now = Date.now(), gap = now - last; last = now;
    rec('beat', {
      gap: Math.round(gap / 1000), music: music.status, playing: music.playing, onTv: onTv(), dev: music.device && music.device.name,
      speaker: speaker.state, loading: state.loading, syncMin: state.updatedAt ? Math.round((now - state.updatedAt) / 60000) : null,
      tokenMin: music.tokenExp ? Math.round((music.tokenExp - now) / 60000) : null, online: navigator.onLine
    });
  }, 60000);
  return 'installed';
})()
