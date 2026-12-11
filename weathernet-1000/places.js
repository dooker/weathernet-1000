/* Places: where the forecast is for.
   - Saved places live in localStorage 'wn_places' as {v: 1, list: [{id, name, area, lat, lon}], current: id}.
   - guess(): an approximate place from the TV's internet address (two services, the second as backup).
   - open(opts): the position popup, in the console's panel design. Used by the loader when no position
     can be found, and from the console (▲) to set a new place. It draws its own keyboard, so the TV's
     keyboard never opens. Typing suggests matching saved places at once, then towns (Open-Meteo
     geocoding); the Search key also looks up districts and street addresses (OpenStreetMap Nominatim,
     which allows no search-as-you-type and at most one request a second). Empty field: saved places. */
'use strict';
var places = (function () {
  var KEY = 'wn_places', MAX = 8;
  var GEO = 'https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=';
  var OSM = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&layer=address&limit=6&accept-language=en&q=';
  var osmAt = 0;    // time of the last OpenStreetMap request, to keep to one a second

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function pos(lat, lon) {
    return Math.abs(lat).toFixed(2) + (lat < 0 ? 'S ' : 'N ') + Math.abs(lon).toFixed(2) + (lon < 0 ? 'W' : 'E');
  }
  // OpenStreetMap answers, one request a second at most
  function osm(q) {
    var wait = Math.max(0, osmAt + 1100 - Date.now());
    return new Promise(function (r) { setTimeout(r, wait); }).then(function () {
      osmAt = Date.now();
      return getJSON(OSM + encodeURIComponent(q), 8000);
    }).then(function (list) {
      return (list || []).map(function (x) {
        var a = x.address || {};
        var name = a.road && a.house_number ? a.road + ' ' + a.house_number : (x.name || a.road || '');
        var town = a.city || a.town || a.village || a.municipality;
        var area = [a.suburb !== name && a.suburb, town !== name && town, a.country].filter(Boolean).join(', ');
        return { name: name, area: area, lat: +x.lat, lon: +x.lon };
      }).filter(function (r) { return r.name && isFinite(r.lat) && isFinite(r.lon); });
    });
  }
  function label(p) { return p.name + (p.area ? ', ' + p.area : ''); }

  function getJSON(url, ms) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url);
      xhr.timeout = ms || 8000;
      xhr.onload = function () {
        if (xhr.status !== 200) return reject(new Error('HTTP ' + xhr.status));
        try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(new Error('bad answer')); }
      };
      xhr.onerror = function () { reject(new Error('network error')); };
      xhr.ontimeout = function () { reject(new Error('timeout')); };
      xhr.send();
    });
  }

  /* ---------- saved places ---------- */
  function valid(p) {
    return !!p && typeof p.name === 'string' && p.name !== '' && typeof p.lat === 'number' && typeof p.lon === 'number' &&
      isFinite(p.lat) && isFinite(p.lon);
  }
  function read() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.v === 1 && Array.isArray(s.list)) { s.list = s.list.filter(valid); return s; }
    } catch (e) { /* unreadable: start over */ }
    return { v: 1, list: [], current: null };
  }
  function write(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage full or blocked */ } }
  function spot(p) { return p.lat.toFixed(2) + ',' + p.lon.toFixed(2); }

  function current() {
    var s = read();
    for (var i = 0; i < s.list.length; i++) if (s.list[i].id === s.current) return s.list[i];
    return s.list[0] || null;
  }
  // Save a place (or find the same spot already saved) and make it the one in use.
  function save(p) {
    var s = read(), found = null;
    s.list.forEach(function (x) { if (spot(x) === spot(p)) found = x; });
    if (!found) {
      found = { id: 'p' + Date.now().toString(36), name: p.name, area: p.area || '', lat: p.lat, lon: p.lon };
      s.list.push(found);
      while (s.list.length > MAX) s.list.shift(); // the new one is last, so it stays
    }
    s.current = found.id;
    write(s);
    return found;
  }

  /* ---------- approximate place from the internet address ---------- */
  function guess() {
    function ok(p) { if (!valid(p)) throw new Error('no position'); p.approx = true; return p; }
    return getJSON('https://ipapi.co/json/', 6000).then(function (j) {
      return ok({ name: j.city, area: [j.region, j.country_name].filter(Boolean).join(', '), lat: j.latitude, lon: j.longitude });
    }).catch(function () {
      return getJSON('https://ipwho.is/', 6000).then(function (j) {
        return ok({ name: j.city, area: [j.region, j.country].filter(Boolean).join(', '), lat: j.latitude, lon: j.longitude });
      });
    }).catch(function () { return null; });
  }

  /* ---------- the position popup ---------- */
  var cur = null; // {wrap, key, type}

  // The popup draws its own keyboard: no text field gets focus, so the TV's keyboard never opens.
  // Each row is 11 units wide; w is a key's width in units.
  var KB = [
    '1234567890-'.split(''),
    'QWERTYUIOPÅ'.split(''),
    'ASDFGHJKLÖÄ'.split(''),
    "ZXCVBNM',.".split('').concat([{ k: 'del', t: '⌫' }]),
    [{ k: ' ', t: 'Space', w: 5 }, { k: 'clr', t: 'Clear', w: 2 }, { k: 'go', t: 'Search', w: 4 }]
  ].map(function (row) {
    var u = 0;
    return row.map(function (key) {
      if (typeof key === 'string') key = { k: key, t: key };
      key.w = key.w || 1; key.u = u; u += key.w;
      return key;
    });
  });
  var MAXLEN = 40;

  // opts: alert (text for an error line), current (place in use), required (Back retries instead of closing),
  //       onPick(place), onBack()
  function open(opts) {
    close();
    var text = '', results = [], saved = [], sel = -1, timer = 0, req = 0, failed = false, deepQ = '';
    var row = 1, col = 0, unit = 0; // keyboard focus: row, key index in the row, unit column kept on ▲ ▼
    var wrap = document.createElement('div');
    wrap.className = 'pl';
    wrap.innerHTML =
      '<section class="panel pl-box">' +
        '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>' +
        '<div class="ph"><span class="pid">SYS</span><span class="ptitle">Set position</span><span class="ruler"></span><span class="ptag">GEO</span></div>' +
        (opts.alert ? '<div class="pl-alert"><b>ERR</b><span>' + esc(opts.alert) + '</span></div>' : '') +
        (opts.current ? '<div class="pl-cur"><span class="k">In use</span><span class="v">' + esc(opts.current.name) +
          (opts.current.approx ? ' [APPROX]' : '') + '</span></div>' : '') +
        '<div class="pl-cols">' +
          '<div class="pl-left">' +
            '<div class="pl-q">Type a town, district or street</div>' +
            '<div class="pl-field"><span id="pl-in"></span><i class="pl-caret"></i></div>' +
            '<div id="pl-st" class="pl-st"></div>' +
            '<div id="pl-kb" class="pl-kb">' + KB.map(function (r, ri) {
              return r.map(function (key, ki) {
                return '<b class="key' + (key.w > 1 ? ' wide' : '') + (key.k === 'go' ? ' go' : '') + '" data-r="' + ri + '" data-i="' + ki +
                  '" style="grid-column: span ' + key.w + '">' + esc(key.t) + '</b>';
              }).join('');
            }).join('') + '</div>' +
          '</div>' +
          '<div class="pl-right">' +
            '<div id="pl-lh" class="pl-q"></div>' +
            '<div id="pl-res" class="pl-list"></div>' +
          '</div>' +
        '</div>' +
        '<div class="pl-keys">◀ ▶ ▲ ▼ Move &nbsp;·&nbsp; OK Type or pick &nbsp;·&nbsp; Search also finds streets &nbsp;·&nbsp; Back ' +
          (opts.required ? 'retry automatic position' : 'close') + '</div>' +
      '</section>';
    $('stage').appendChild(wrap);
    var keys = wrap.querySelectorAll('.pl-kb .key');
    cur = { wrap: wrap, key: key, type: type };

    function status(t, cls) { var st = $('pl-st'); st.textContent = t; st.className = 'pl-st' + (cls ? ' ' + cls : ''); }
    function q() { return text.trim(); }
    function shown() { return q() ? results : saved; }
    function paint() {
      $('pl-in').textContent = text;
      var f = wrap.querySelector('.pl-field'); f.scrollLeft = f.scrollWidth; // long text: keep its end in view
      var rows = shown(), use = current();
      $('pl-lh').textContent = q() ? (rows.length ? 'Matches' : '') : (rows.length ? 'Saved places' : '');
      $('pl-res').innerHTML = rows.map(function (r, i) {
        var inUse = use && r.id === use.id;
        return '<div class="row' + (i === sel ? ' on' : '') + (r.id ? ' saved' : '') + '"><span class="nm">' + esc(r.name) + '</span>' +
          '<span class="ar">' + esc(r.area) + '</span><span class="ps">' + (inUse ? '● In use' : r.id ? '● Saved' : pos(r.lat, r.lon)) + '</span></div>';
      }).join('');
      // an area squeezed to a sliver shows only a stray letter: drop it, the name gets the room
      Array.prototype.forEach.call($('pl-res').querySelectorAll('.ar'), function (el) {
        if (el.textContent && el.clientWidth < 80 && el.scrollWidth > el.clientWidth) el.style.display = 'none';
      });
      for (var i = 0; i < keys.length; i++) {
        keys[i].classList.toggle('on', sel < 0 && +keys[i].getAttribute('data-r') === row && +keys[i].getAttribute('data-i') === col);
      }
      wrap.classList.toggle('in-list', sel >= 0);
    }
    function flash(r, i) {
      var el = wrap.querySelector('.key[data-r="' + r + '"][data-i="' + i + '"]');
      if (!el) return;
      el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
    }

    // Saved places that match what is typed come first, at once; town matches follow from the search.
    function savedMatches() {
      var t = q().toLowerCase();
      return read().list.slice().reverse().filter(function (p) {
        return (p.name + ' ' + (p.area || '')).toLowerCase().split(/[\s,]+/).some(function (w) { return w.indexOf(t) === 0; }) ||
          p.name.toLowerCase().indexOf(t) === 0;
      });
    }
    function merge(lists) {
      var seen = {};
      return [].concat.apply([], lists).filter(function (r) {
        var k = r.lat.toFixed(2) + ' ' + r.lon.toFixed(2) + ' ' + r.name.toLowerCase();
        return seen[k] ? false : (seen[k] = true);
      }).slice(0, 8);
    }
    function showSaved() {
      saved = read().list.slice().reverse(); // newest first
      results = []; failed = false; deepQ = '';
      status(saved.length ? '▶ for saved places' : 'Waiting for input', 'idle');
      paint();
    }
    function changed() {
      sel = -1; clearTimeout(timer); req++; deepQ = '';
      if (!q()) { showSaved(); return; }
      results = savedMatches(); paint();
      if (q().length < 2) { status(results.length ? '▶ to choose' : 'Type at least 2 letters', 'idle'); return; }
      status('Searching geo-index', 'busy');
      timer = setTimeout(function () { run(false); }, 350);
    }

    // deep: also search districts and streets on OpenStreetMap (Search key, never while typing)
    function run(deep) {
      clearTimeout(timer);
      var s = q();
      deepQ = deep ? s : '';
      if (s.length < 2) { status('Type at least 2 letters', 'idle'); return; }
      var my = ++req, mine = savedMatches();
      status(deep ? 'Searching towns, districts and streets' : 'Searching geo-index', 'busy');
      function settle(p) { return p.then(function (v) { return v; }, function () { return null; }); }
      var town = settle(getJSON(GEO + encodeURIComponent(s), 8000).then(function (j) {
        return ((j && j.results) || []).filter(function (r) { return typeof r.latitude === 'number'; }).map(function (r) {
          return { name: r.name, area: [r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude };
        });
      }));
      Promise.all([town, deep ? settle(osm(s)) : null]).then(function (got) {
        if (my !== req || !cur) return;
        var a = got[0], b = got[1];
        failed = !a && !(deep && b);
        results = merge([mine, a || [], b || []]);
        if (failed && !results.length) { paint(); status('Geo-index offline · Search to retry', 'warn'); return; }
        if (deep && results.length) sel = 0; // after Search, go straight to the matches
        paint();
        if (results.length) status(results.length + (results.length === 1 ? ' match' : ' matches') + (sel < 0 ? ' · ▶ to choose' : '') +
          (deep ? (b ? ' · map data © OpenStreetMap' : ' · street search offline') : ' · Search for streets'));
        else status('No match' + (deep ? '' : ' · Search looks up districts and streets'), 'warn');
      });
    }

    function type(ch) { if (text.length < MAXLEN) { text += ch; changed(); } }
    function del() { if (text) { text = text.slice(0, -1); changed(); } }
    function press(k) {
      if (k === 'del') del();
      else if (k === 'clr') { if (text) { text = ''; changed(); } }
      else if (k === 'go') { if (q() && q() === deepQ && !failed && results.length) { sel = 0; paint(); } else run(true); }
      else if (k === ' ') { if (text && text.slice(-1) !== ' ') type(' '); }
      else type(k);
    }
    function moveRow(d) {
      var r = row + d;
      if (r < 0 || r >= KB.length) return;
      row = r;
      for (var i = 0; i < KB[r].length; i++) if (unit >= KB[r][i].u && unit < KB[r][i].u + KB[r][i].w) { col = i; break; }
      paint();
    }
    function moveCol(d) {
      var c = col + d;
      if (c < 0) return;
      if (c >= KB[row].length) { if (shown().length) { sel = 0; paint(); } return; } // ▶ past the keyboard: the list
      col = c; unit = KB[row][c].u; paint();
    }
    function pick(p) { close(); opts.onPick(save(p)); } // a saved place is found again and becomes the one in use
    function back() { close(); if (opts.onBack) opts.onBack(); }

    function key(k) {
      if (sel < 0) {
        if (k === 37) moveCol(-1);
        else if (k === 39) moveCol(1);
        else if (k === 38) moveRow(-1);
        else if (k === 40) moveRow(1);
        else if (k === 13) { flash(row, col); press(KB[row][col].k); }
        else if (k === 8) del();
        else if (k === 10009) back();
      } else {
        if (k === 38) { if (sel > 0) { sel--; paint(); } }
        else if (k === 40) { if (sel < shown().length - 1) { sel++; paint(); } }
        else if (k === 13) pick(shown()[sel]);
        else if (k === 37 || k === 10009) { sel = -1; paint(); }
      }
    }

    showSaved();
  }

  function close() {
    if (!cur) return;
    if (cur.wrap.parentNode) cur.wrap.parentNode.removeChild(cur.wrap);
    cur = null;
  }

  // While the popup is open it gets every key first, and nothing reaches the console behind it. The Play
  // keys still work. A real keyboard (Bluetooth or USB) types straight into the field; Enter searches.
  var PASS = { 415: 1, 19: 1, 10252: 1 };
  var TYPE = /^[0-9A-Za-zÅÄÖåäöÉéÜü' ,.\-]$/;
  window.addEventListener('keydown', function (e) {
    if (!cur || PASS[e.keyCode]) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key && TYPE.test(e.key)) { cur.type(e.key.toUpperCase()); return; }
    cur.key(e.keyCode);
  }, true);

  return { current: current, guess: guess, open: open, close: close, pos: pos, label: label,
    isOpen: function () { return !!cur; } };
})();
