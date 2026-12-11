/* Spotify login on the TV with a QR code (#8). Nothing personal is built into the app: each household
   links its own Spotify account, through its own free Spotify developer app (Spotify allows 5 accounts
   per app in development mode, so no app can be shared with everyone).

   1. The TV makes a one-time secret (PKCE verifier) and a random relay topic, and shows a QR code that
      opens the phone page (docs/login.html) with the topic and the secret's hash.
   2. On the phone: the household's Client ID (asked once, remembered there), then Spotify's login.
      Spotify returns to the phone page, which posts the one-time code to https://ntfy.sh/<topic>.
   3. The TV polls the topic, trades the code plus its secret for a login, and stores the login in its
      own storage (sp_client, sp_refresh). The code is useless without the secret, which never leaves the TV.

   link.start(onChange) begins (or restarts) a code; link.state is one of:
   waiting, relay-down (still waiting, the relay can't be reached), linking, failed, expired, linked. */
var link = (function () {
  'use strict';
  // where the phone page lives (docs/login.html on GitHub Pages). The local dev server serves the same
  // page at /login.html for working on it: ?localpage uses that one (Spotify allows http://127.0.0.1).
  var PAGE = /[?&]localpage\b/.test(location.search)
    ? 'http://127.0.0.1:' + (location.port || 80) + '/login.html'
    : 'https://dooker.github.io/weathernet-1000/login.html';
  var RELAY = 'https://ntfy.sh/';
  var VALID_MS = 15 * 60 * 1000, POLL_MS = 6000; // ntfy.sh allows one request per 5 s per address, after a burst
  var api = { state: null, url: '', reason: '', until: 0, name: '' };
  var timer = null, seq = 0, onChange = function () {}, verifier = '', topic = '', fails = 0;

  /* ---------- SHA-256 and random strings (crypto.subtle may be missing outside https) ---------- */
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256(ascii) { // returns 32 bytes; input is ASCII (the verifier)
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var bytes = [], i;
    for (i = 0; i < ascii.length; i++) bytes.push(ascii.charCodeAt(i) & 0xFF);
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xFF);
    var w = new Array(64), ror = function (x, n) { return (x >>> n) | (x << (32 - n)); };
    for (var off = 0; off < bytes.length; off += 64) {
      for (i = 0; i < 16; i++) w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      for (i = 16; i < 64; i++) {
        var s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (i = 0; i < 64; i++) {
        var t1 = (hh + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        var t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
    }
    var out = [];
    h.forEach(function (v) { out.push((v >>> 24) & 0xFF, (v >>> 16) & 0xFF, (v >>> 8) & 0xFF, v & 0xFF); });
    return out;
  }
  function b64url(bytes) {
    var s = '';
    bytes.forEach(function (b) { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function randomString(n) {
    var a = new Uint8Array(n);
    crypto.getRandomValues(a);
    return b64url(Array.prototype.slice.call(a)).slice(0, n);
  }

  function xhr(method, url, headers, body) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open(method, url);
      x.timeout = 10000;
      Object.keys(headers || {}).forEach(function (k) { x.setRequestHeader(k, headers[k]); });
      x.onload = function () { resolve({ status: x.status, text: x.responseText || '' }); };
      x.onerror = function () { reject(new Error('network')); };
      x.ontimeout = function () { reject(new Error('timeout')); };
      x.send(body || null);
    });
  }

  function set(state, reason) { api.state = state; api.reason = reason || ''; onChange(api); }

  function start(cb) {
    if (cb) onChange = cb;
    stop();
    var my = ++seq;
    verifier = randomString(64);
    topic = 'wn1000-' + randomString(24);
    fails = 0;
    api.until = Date.now() + VALID_MS;
    api.url = PAGE + '#s=' + topic + '&c=' + b64url(sha256(verifier));
    // the household's Client ID, once the TV knows it: later people only log in (it isn't a secret)
    var cid = localStorage.getItem('sp_client') || localStorage.getItem('sp_client_last') || '';
    if (/^[0-9a-f]{32}$/.test(cid)) api.url += '&i=' + cid;
    set('waiting');
    var tick = function () {
      if (my !== seq) return;
      if (Date.now() > api.until) { set('expired'); return; }
      poll().then(function (msg) {
        if (my !== seq) return;
        if (fails) { fails = 0; set('waiting'); }
        if (msg) return exchange(msg, my);
        timer = setTimeout(tick, POLL_MS);
      }, function () {
        if (my !== seq) return;
        if (++fails >= 3 && api.state !== 'relay-down') set('relay-down');
        timer = setTimeout(tick, POLL_MS * Math.min(fails + 1, 5)); // after a refusal (429) or no answer: wait longer
      });
    };
    timer = setTimeout(tick, 1000);
  }

  function stop() { seq++; clearTimeout(timer); timer = null; }

  // the newest login message on the topic, or null
  function poll() {
    // every topic is new and random, so no time filter: one on the TV's clock could miss the phone's message
    return xhr('GET', RELAY + topic + '/json?poll=1').then(function (r) {
      if (r.status !== 200) throw new Error('relay HTTP ' + r.status);
      var found = null;
      r.text.split('\n').forEach(function (line) {
        if (!line) return;
        try {
          var ev = JSON.parse(line), m = ev.event === 'message' && JSON.parse(ev.message);
          if (m && m.code && m.client_id && m.redirect_uri) found = m;
          else if (m && m.error) found = m;
        } catch (e) { /* not ours */ }
      });
      return found;
    });
  }

  function exchange(m, my) {
    if (m.error) { set('failed', m.error === 'access_denied' ? 'CANCELLED ON THE PHONE' : 'SPOTIFY SAID NO (' + String(m.error).toUpperCase() + ')'); return; }
    set('linking');
    var body = 'grant_type=authorization_code&code=' + encodeURIComponent(m.code) +
      '&redirect_uri=' + encodeURIComponent(m.redirect_uri) + '&client_id=' + encodeURIComponent(m.client_id) +
      '&code_verifier=' + encodeURIComponent(verifier);
    return xhr('POST', 'https://accounts.spotify.com/api/token', { 'Content-Type': 'application/x-www-form-urlencoded' }, body)
      .then(function (r) {
        if (my !== seq) return;
        var j = null;
        try { j = JSON.parse(r.text); } catch (e) { /* not JSON */ }
        if (r.status !== 200 || !j || !j.refresh_token) {
          var err = (j && j.error) || '', why = (j && j.error_description) || '';
          set('failed', /redirect/i.test(why) ? 'REDIRECT URI MISSING IN YOUR SPOTIFY APP'
            : err === 'invalid_client' ? 'WRONG CLIENT ID' : err === 'invalid_grant' ? 'CODE ALREADY USED'
            : 'SPOTIFY SAID NO (' + (err || 'HTTP ' + r.status).toUpperCase() + ')');
          return;
        }
        localStorage.setItem('sp_client', m.client_id);
        localStorage.setItem('sp_client_last', m.client_id); // kept after the login is forgotten, for the next QR code
        localStorage.setItem('sp_refresh', j.refresh_token);
        api.access = { token: j.access_token, exp: Date.now() + j.expires_in * 1000, scope: j.scope || '' };
        return xhr('GET', 'https://api.spotify.com/v1/me', { Authorization: 'Bearer ' + j.access_token }).then(function (me) {
          var p = null;
          try { p = JSON.parse(me.text); } catch (e) { /* no name */ }
          api.name = (p && (p.display_name || p.id)) || '';
          if (api.name) localStorage.setItem('sp_name', api.name); else localStorage.removeItem('sp_name');
        }, function () { /* the name is only for show */ }).then(function () {
          // tell the phone it worked (no account name: the relay is public)
          xhr('POST', RELAY + topic, { 'Content-Type': 'text/plain' }, JSON.stringify({ linked: true })).catch(function () {});
          stop();
          set('linked');
        });
      }, function () { if (my === seq) set('failed', 'CANNOT REACH SPOTIFY'); });
  }

  api.start = start;
  api.stop = stop;
  api.page = PAGE;
  // stored login, or null
  api.stored = function () {
    var c = localStorage.getItem('sp_client'), r = localStorage.getItem('sp_refresh');
    return c && r ? { clientId: c, refreshToken: r, name: localStorage.getItem('sp_name') || '' } : null;
  };
  // forget the login on this TV (Settings will offer this, #11)
  api.forget = function () { ['sp_client', 'sp_refresh', 'sp_name'].forEach(function (k) { localStorage.removeItem(k); }); };
  api.sha256 = sha256; api.b64url = b64url; // for the checks in dev
  return api;
})();
