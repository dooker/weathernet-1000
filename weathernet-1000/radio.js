/* Online radio (#45): W-08 FM, a view of its own next to W-02 (Spotify stays there, untouched). No login, no limit.

   Stations come from Radio Browser (radio-browser.info), a free open directory, no key: the most played ones in the
   place's country, and the search (stations.js). Each play is counted with its /url call, as its terms ask.

   The dial holds a band of stations: the saved ones first (★, up to 8), then the country's most played. It shows
   8 at a time; stepping past the edge turns to the next 8. RADIO in the button row (buttons.js) opens the view and
   puts the remote on the dial:
     dial      ◀ ▶ tune (the station plays once you rest on it), OK plays or, when it plays, is done, ▼ to the buttons
     buttons   PLAY / PAUSE · AUTO SEARCH · FIND STATION · SAVE / REMOVE; ▲ back to the dial
     Back, or 20 s without a key, leaves. With FM at full height ◀ ▶ and OK go straight to the dial.
   AUTO SEARCH plays each station for 8 s and moves on, skipping silent ones, until OK keeps one.

   Radio and Spotify never sound at once on this TV: the one started last stops the other. After a restart the
   needle is back on the last station, silent: at start the sound is Spotify's, as before.
   Stored in localStorage 'wn_radio': {v: 1, saved: [station], last: station}. */
'use strict';
var radio = (function () {
  var KEY = 'wn_radio', MAX = 8, PAGE = 8, BAND = 40;
  var SCAN_MS = 8000, TUNE_MS = 12000, SCAN_TUNE_MS = 6000, IDLE_MS = 20000, DIR_RETRY_MS = 60000, DAY_MS = 86400000;
  var REDIAL = [2000, 5000, 15000, 30000, 60000, 60000, 60000, 60000]; // a lost stream: wait this long, then try again

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function say2(msg) { if (window.log) log(msg); }

  /* ---------- the directory ---------- */
  var hosts = ['de1.api.radio-browser.info', 'fi1.api.radio-browser.info'], asked = false;
  function fetchJSON(url) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('GET', url); x.timeout = 8000;
      x.onload = function () { try { if (x.status !== 200) throw new Error('HTTP ' + x.status); resolve(JSON.parse(x.responseText)); } catch (e) { reject(e); } };
      x.onerror = x.ontimeout = function () { reject(new Error('no answer')); };
      x.send();
    });
  }
  // Tries each server in turn; the one that answers goes first next time. All down: asks for the current list, once.
  function api(path) {
    var list = hosts.slice();
    function next(i) {
      if (i >= list.length) {
        if (asked) return Promise.reject(new Error('directory offline'));
        asked = true;
        return fetchJSON('https://all.api.radio-browser.info/json/servers').then(function (s) {
          var more = s.map(function (x) { return x.name; }).filter(function (n, k, a) { return a.indexOf(n) === k && list.indexOf(n) < 0; });
          if (!more.length) throw new Error('directory offline');
          hosts = hosts.concat(more); list = more;
          return next(0);
        });
      }
      return fetchJSON('https://' + list[i] + path).then(function (j) {
        asked = false;
        hosts = [list[i]].concat(hosts.filter(function (h) { return h !== list[i]; }));
        return j;
      }, function () { return next(i + 1); });
    }
    return next(0);
  }

  var PLAYS = /^(MP3|AAC|AAC\+|OGG|FLAC)$/; // "AAC,H.264" is a TV channel
  function playable(s) { return !!s.stationuuid && !!(s.url_resolved || s.url) && (PLAYS.test(s.codec) || (s.codec === 'UNKNOWN' && !!s.hls)); }
  // what we keep of a directory entry
  function station(s) {
    var tags = String(s.tags || '').split(',').map(function (t) { return t.trim(); }).filter(function (t) {
      return t && t.length <= 16 && !/^(radio|music|fm|online|live)$/i.test(t) && t.toLowerCase() !== String(s.country).toLowerCase();
    }).filter(function (t, i, a) { return !i || t.toLowerCase().indexOf(a[0].toLowerCase()) < 0; }); // not "christmas · christmas music"
    return { id: s.stationuuid, name: String(s.name || '').replace(/\s+/g, ' ').trim() || 'UNNAMED', cc: s.countrycode || '', country: landName(s),
      tags: tags.slice(0, 2).join(' · '), url: s.url_resolved || s.url, alt: s.url_resolved && s.url !== s.url_resolved ? s.url : '',
      codec: s.codec === 'UNKNOWN' ? '' : s.codec, kbps: s.bitrate > 0 && s.bitrate < 2000 ? s.bitrate : 0 };
  }
  function landName(s) { // the short name: "United Kingdom", not "The United Kingdom Of Great Britain And Northern Ireland"
    try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(s.countrycode) || s.country; } catch (e) { return s.country || ''; }
  }
  function plain(name) { return name.toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]/g, ''); }
  // playable ones only, and each name once a country (the directory lists some stations several times)
  function tidy(list) {
    var seen = {};
    return list.filter(playable).map(station).filter(function (s) {
      var k = s.cc + '|' + (plain(s.name) || s.id);
      if (seen[k]) return false;
      return (seen[k] = true);
    });
  }
  var LIST = '&hidebroken=true&order=clickcount&reverse=true';

  // Country names to codes: saved places hold only the name ("Vantaa, Finland").
  var codes = null;
  function codeOf(name) {
    if (!codes) {
      codes = {};
      try {
        var dn = new Intl.DisplayNames(['en'], { type: 'region' }), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        A.split('').forEach(function (a) { A.split('').forEach(function (b) {
          var c = a + b, n = dn.of(c);
          if (n !== c && new Intl.Locale('und-' + c).region === c) codes[n.toLowerCase()] = c; // not the old names of a code (UK, SU)
        }); });
      } catch (e) { /* an older TV: the name itself is asked for */ }
    }
    return codes[String(name).toLowerCase()] || '';
  }
  function here() { // the country of the place in use, '' when unknown
    var p = window.state && state.place;
    return p && p.area ? p.area.split(',').pop().trim() : '';
  }
  function inCountry(name) { var c = codeOf(name); return c ? 'countrycode=' + c : 'country=' + encodeURIComponent(name); }

  var top = { list: [], country: null, at: 0, busy: false, failed: false, retryAt: 0 };
  function loadTop() {
    var c = here();
    if (top.busy || (top.country === c && (top.failed ? Date.now() < top.retryAt : Date.now() - top.at < DAY_MS))) return;
    if (top.country !== c) top.list = [];
    top.busy = true; top.country = c;
    api('/json/stations/search?' + (c ? inCountry(c) : '') + '&limit=100' + LIST).then(function (j) {
      if (j.length || !c) return j;
      return api('/json/stations/search?limit=100' + LIST); // no station in this country: the world's
    }).then(function (j) {
      top.busy = false;
      if (here() !== c) { loadTop(); return; } // the place changed meanwhile
      if (top.failed) say2('STATION DIRECTORY BACK ONLINE');
      top.failed = false; top.at = Date.now(); top.list = tidy(j).slice(0, BAND);
      if (!cur) cur = band()[0] || null;
      paint();
    }, function () {
      top.busy = false;
      if (!top.failed) say2('STATION DIRECTORY DARK · RETRYING');
      top.failed = true; top.retryAt = Date.now() + DIR_RETRY_MS;
      paint();
    });
  }

  // The search: by name, genre and country; this place's country first, then the most played.
  function search(q) {
    var e = encodeURIComponent(q), low = q.toLowerCase(), asks = ['name=' + e, 'tag=' + e.toLowerCase()];
    codeOf('');
    var land = Object.keys(codes).filter(function (n) { return low.length > 2 && n.indexOf(low) === 0; })[0];
    if (land) asks.unshift('countrycode=' + codes[land]);
    var failed = 0;
    return Promise.all(asks.map(function (a) {
      return api('/json/stations/search?' + a + '&limit=60' + LIST).catch(function () { failed++; return []; });
    })).then(function (got) {
      if (failed === asks.length) throw new Error('directory offline');
      var mine = codeOf(here()), all = tidy([].concat.apply([], got));
      return all.filter(function (s) { return s.cc === mine; }).concat(all.filter(function (s) { return s.cc !== mine; })).slice(0, 40);
    });
  }

  /* ---------- saved stations ---------- */
  function valid(s) { return !!s && typeof s.id === 'string' && typeof s.name === 'string' && /^https?:/.test(s.url || ''); }
  var store = (function () {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.v === 1 && Array.isArray(s.saved)) return { v: 1, saved: s.saved.filter(valid).slice(0, MAX), last: valid(s.last) ? s.last : null };
    } catch (e) { /* unreadable: start over */ }
    return { v: 1, saved: [], last: null };
  })();
  function write() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* storage full or blocked */ } }
  function at(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return i; return -1; }
  function isSaved(id) { return at(store.saved, id) >= 0; }
  // true when it is saved or removed; false when all 8 places are taken
  function toggleSave(s) {
    var i = at(store.saved, s.id);
    if (i >= 0) { store.saved.splice(i, 1); say2('STATION REMOVED: ' + s.name.toUpperCase()); }
    else if (store.saved.length >= MAX) { note(MAX + ' SAVED ALREADY · REMOVE ONE FIRST'); say2('NO ROOM: ' + MAX + ' STATIONS SAVED'); return false; }
    else { store.saved.push(s); say2('STATION SAVED: ' + s.name.toUpperCase()); }
    write(); paint();
    return true;
  }

  /* ---------- the band on the dial ---------- */
  var cur = store.last || store.saved[0] || null; // the station under the needle
  function band() {
    var b = store.saved.slice();
    if (cur && at(b, cur.id) < 0 && at(top.list, cur.id) < 0) b.push(cur); // found in the search, or from another country
    top.list.forEach(function (s) { if (at(b, s.id) < 0) b.push(s); });
    return b;
  }

  /* ---------- the player ----------
     off · tuning · on · lost (it played, then the stream dropped: tries again by itself) · fail · blocked (the TV wants a key press) */
  var status = 'off', audio = null, tuneTimer = 0, redial = 0, redialTimer = 0, startedAt = 0, moved = 0, movedAt = 0, mine = false;
  function active() { return status === 'on' || status === 'tuning' || status === 'lost' || status === 'blocked'; }
  function drop() {
    clearTimeout(tuneTimer); clearTimeout(redialTimer);
    if (!audio) return;
    var a = audio; audio = null; // its late events are ignored from here on
    a.pause(); a.removeAttribute('src'); a.load(); // lets go of the stream and the TV's decoder
  }
  function set(s) { status = s; paint(); }

  function play(s) {
    if (s) cur = s;
    if (!cur) return;
    if (window.boot && !boot.done()) return;
    status = 'tuning'; redial = 0; mine = true; startedAt = Date.now();
    store.last = cur; write();
    hushSpotify();
    tune(cur, [cur.url, cur.alt].filter(Boolean), false);
  }
  function tune(s, urls, fresh) {
    drop();
    if (status !== 'lost') status = 'tuning';
    var a = audio = new Audio(), played = false;
    a.preload = 'auto';
    function failed() {
      if (a !== audio) return;
      if (played) { lost(s); return; }
      if (urls.length > 1) { tune(s, urls.slice(1), fresh); return; }
      drop();
      if (fresh) { given(s); return; }
      // the address may have changed since it was saved: ask the directory for the one it has now
      var me = audio = {}; me.pause = me.removeAttribute = me.load = function () {}; // holds the place while asking
      api('/json/stations/byuuid/' + encodeURIComponent(s.id)).then(function (j) {
        if (me !== audio) return;
        var n = j[0] && playable(j[0]) ? station(j[0]) : null;
        if (!n || urls.indexOf(n.url) >= 0 || n.url === s.url) { given(s); return; }
        s.url = n.url; s.alt = n.alt; write();
        tune(s, [n.url, n.alt].filter(Boolean), true);
      }, function () { if (me === audio) given(s); });
    }
    a.addEventListener('playing', function () {
      if (a !== audio) return;
      clearTimeout(tuneTimer);
      moved = a.currentTime; movedAt = Date.now();
      if (!played) {
        played = true;
        if (status !== 'lost') { say2('ON AIR: ' + s.name.toUpperCase()); api('/json/url/' + encodeURIComponent(s.id)).catch(function () {}); } // counts the play
        redial = 0;
        set('on');
        if (scan) scanNext(SCAN_MS);
      }
    });
    a.addEventListener('error', failed);
    a.addEventListener('ended', failed); // live radio doesn't end: the server closed the line
    a.src = urls[0];
    var p = a.play();
    if (p && p.catch) p.catch(function (e) {
      if (a !== audio || !e) return;
      if (e.name === 'NotAllowedError') { drop(); stopScan(); set('blocked'); say2('RADIO: PRESS OK TO OPEN THE SPEAKERS'); }
      else if (e.name !== 'AbortError') failed();
    });
    clearTimeout(tuneTimer);
    tuneTimer = setTimeout(failed, scan ? SCAN_TUNE_MS : TUNE_MS);
    paint();
  }
  function given(s) { // no address of it answers
    drop();
    if (status === 'lost') { lost(s); return; }
    if (scan) { status = 'fail'; scanNext(0); return; }
    say2('STATION OFF AIR: ' + s.name.toUpperCase());
    set('fail');
  }
  function lost(s) {
    drop();
    if (scan) { scanNext(0); return; }
    if (redial >= REDIAL.length) { say2('STATION OFF AIR: ' + s.name.toUpperCase()); set('fail'); return; }
    if (status !== 'lost') say2('RADIO SIGNAL LOST · REROUTING');
    set('lost');
    redialTimer = setTimeout(function () { tune(s, [s.url, s.alt].filter(Boolean), true); }, REDIAL[redial++]);
  }
  // A stream can hang without an error: no sound for 12 s counts as lost.
  setInterval(function () {
    if (status !== 'on' || !audio) return;
    if (audio.currentTime !== moved) { moved = audio.currentTime; movedAt = Date.now(); } else if (Date.now() - movedAt > 12000) lost(cur);
  }, 3000);
  window.addEventListener('online', function () { if (status === 'lost' && cur) { redial = 0; tune(cur, [cur.url, cur.alt].filter(Boolean), true); } });

  function stop() { clearTimeout(stepTimer); stopScan(); drop(); if (status !== 'off') set('off'); }
  function toggle() { if (active() && status !== 'blocked') { stop(); say2('RADIO SILENT'); } else play(); }

  /* ---------- sharing the sound with Spotify (app.js) ---------- */
  function hushSpotify() {
    speaker.wantPlay = false; // a player still warming up doesn't take the sound any more
    var p = speaker.player;
    if (!p || !p.getCurrentState) return;
    p.getCurrentState().then(function (s) {
      if (!s || s.paused) return;
      say2('SPOTIFY PAUSED · RADIO HAS THE SOUND');
      return p.pause().then(function () { setTimeout(pollMusic, 1000); });
    }).catch(function () { /* no player on this TV */ });
  }
  // app.js: the viewer starts Spotify here, or Spotify was started here from a phone
  function yieldTo(byKey) {
    if (!active()) { if (byKey) mine = false; return; }
    if (!byKey && Date.now() - startedAt < 4000) { hushSpotify(); return; } // Spotify's last word before its pause took
    stop(); mine = false;
    say2('RADIO SILENT · SPOTIFY HAS THE SOUND');
  }
  // The remote's Play key: the radio's when it was the last to play (or the remote is on the dial), else Spotify's.
  function playKey() {
    if (!focus && !mine) return false;
    toggle();
    return true;
  }

  /* ---------- tuning and the auto search ---------- */
  var stepTimer = 0, scan = null;
  function step(d) {
    var b = band();
    if (!b.length) { loadTop(); return; }
    var i = cur ? at(b, cur.id) : -1;
    cur = b[((i + d) % b.length + b.length) % b.length];
    drop(); status = 'tuning'; paint();
    clearTimeout(stepTimer);
    stepTimer = setTimeout(function () { play(); }, scan ? 0 : 450); // quick presses pass stations by without calling them
  }
  function startScan() {
    if (!band().length) { loadTop(); return; }
    scan = { left: band().length, until: 0, timer: 0 };
    say2('AUTO SEARCH: SWEEPING THE BAND');
    step(1);
  }
  function scanNext(ms) {
    if (!scan) return;
    clearTimeout(scan.timer);
    scan.until = Date.now() + ms;
    scan.timer = setTimeout(function () {
      if (!scan) return;
      if (--scan.left <= 0) { stopScan(); if (status !== 'on') set('fail'); else paint(); say2('AUTO SEARCH: END OF THE BAND'); return; }
      step(1);
    }, ms);
  }
  function stopScan() { if (scan) { clearTimeout(scan.timer); scan = null; } }
  function keep() { stopScan(); say2('LOCKED ON: ' + cur.name.toUpperCase()); if (status !== 'on' && status !== 'tuning') play(); paint(); }

  /* ---------- the panel ---------- */
  var focus = '', act = 0, idle = 0, noteText = '', noteTimer = 0, drawn = '', dialOf = '';
  function note(t) { noteText = t; clearTimeout(noteTimer); noteTimer = setTimeout(function () { noteText = ''; paint(); }, 4000); paint(); }
  function acts() {
    return [
      { id: 'play', label: active() && status !== 'blocked' ? 'PAUSE' : 'PLAY', off: !cur, run: toggle },
      { id: 'scan', label: scan ? 'STOP SEARCH' : 'AUTO SEARCH', run: function () { if (scan) keep(); else startScan(); } },
      { id: 'find', label: 'FIND STATION', run: function () { stations.open({}); } },
      { id: 'save', label: cur && isSaved(cur.id) ? 'REMOVE ★' : 'SAVE ★', off: !cur, run: function () { stopScan(); if (cur) toggleSave(cur); } }
    ];
  }
  function touchOn() { return !!(window.touch && touch.on); }
  function headline() {
    if (noteText) return [noteText, ''];
    if (!cur) return top.failed ? ['DIRECTORY OFFLINE · RETRYING', ''] : ['ASKING THE STATION DIRECTORY', 'wait'];
    if (scan && status === 'on') return ['AUTO SEARCH · NEXT IN ' + Math.max(1, Math.ceil((scan.until - Date.now()) / 1000)) + ' · ' + (touchOn() ? 'STOP SEARCH' : 'OK') + ' KEEPS THIS ONE', ''];
    if (scan) return ['AUTO SEARCH · LISTENING', 'wait'];
    if (status === 'tuning') return ['TUNING IN', 'wait'];
    if (status === 'lost') return ['SIGNAL LOST · REROUTING', 'wait'];
    if (status === 'blocked') return [(touchOn() ? 'TAP PLAY' : 'PRESS OK') + ' TO OPEN THE SPEAKERS', ''];
    if (status === 'fail') return ['STATION OFF AIR · TRY ANOTHER, OR PLAY AGAIN', ''];
    return [[cur.tags, cur.country, [cur.codec, cur.kbps ? cur.kbps + 'K' : ''].filter(Boolean).join(' ')].filter(Boolean).join(' · '), ''];
  }
  var LAMP = { off: 'STANDBY', tuning: 'TUNING', on: 'ON AIR', lost: 'REROUTING', fail: 'NO SIGNAL', blocked: 'PRESS OK' };

  function row(s) {
    return '<div data-id="' + esc(s.id) + '"' + (cur && s.id === cur.id ? ' class="on"' : '') + '><b>' + (isSaved(s.id) ? '★' : '·') + '</b><span>' + esc(s.name) + '</span><i>' +
      (cur && s.id === cur.id && status === 'on' ? '● ON AIR' : esc(s.tags.split(' · ')[0])) + '</i></div>';
  }
  function paint() {
    if (!$('fm-name') || !window.typeIn) return; // app.js isn't there yet
    var b = band(), i = cur ? at(b, cur.id) : -1, page = Math.max(0, Math.floor(i / PAGE)), h = headline(), a = acts();
    $('fm-title').textContent = say('radio', 'RADIO');
    $('fm-lamp').textContent = !cur ? (top.failed ? 'NO SIGNAL' : 'SCANNING') : scan ? 'SEARCHING' : LAMP[status];
    var name = cur ? cur.name : top.failed ? 'DEAD AIR' : 'SCANNING THE BAND';
    $('fm-name').classList.toggle('idle', !cur || status === 'off' || status === 'fail');
    typeIn($('fm-name'), name, false);
    $('fm-sub').firstChild.textContent = h[0];
    $('fm-sub').firstChild.className = h[1];
    $('fm-count').textContent = b.length ? (top.failed && !top.list.length ? 'DIRECTORY OFFLINE · ' : '') + 'STATION ' + (i + 1) + ' OF ' + b.length : '';

    // the dial's labels only when they change; the needle just moves
    var seen = b.slice(page * PAGE, page * PAGE + PAGE), k = seen.map(function (s) { return s.id + isSaved(s.id); }).join() + '|' + (cur ? cur.id : '');
    if (k !== dialOf) {
      dialOf = k;
      $('fm-marks').innerHTML = seen.map(function (s, n) {
        return '<div class="fm-st' + (n % 2 ? ' lo' : '') + (cur && s.id === cur.id ? ' on' : '') + '" data-id="' + esc(s.id) + '" style="left:' + (n + .5) * 100 / PAGE + '%"><span>' +
          (isSaved(s.id) ? '★ ' : '') + esc(s.name) + '</span></div>';
      }).join('');
    }
    $('fm-needle').style.transform = 'translateX(' + (Math.max(0, i % PAGE) + .5) * 1320 / PAGE + 'px)';
    $('fm-dial').classList.toggle('focus', focus === 'dial');
    $('fm-dial').classList.toggle('empty', !b.length);
    $('fm-dial').classList.toggle('live', status === 'on');

    var html = a.map(function (x, n) { return '<button class="btn' + (focus === 'acts' && n === act ? ' on' : '') + (x.off ? ' off' : '') + '" data-a="' + x.id + '">[ ' + x.label + ' ]</button>'; }).join('');
    var p = layout.panel('FM');
    if (p.classList.contains('full')) {
      html += '|' + '<div><div class="lv-head">SAVED ★ ' + store.saved.length + ' / ' + MAX + '</div>' + (store.saved.map(row).join('') || '<p>NOTHING SAVED YET. SAVE ★ KEEPS THE STATION UNDER THE NEEDLE HERE.</p>') + '</div>' +
        '<div><div class="lv-head">MOST PLAYED' + (top.country ? ' · ' + esc(top.country) : '') + '</div>' +
        (top.list.filter(function (s) { return !isSaved(s.id); }).slice(0, 8).map(row).join('') || '<p>' + (top.failed ? 'THE STATION DIRECTORY DOESN\'T ANSWER. RETRYING.' : 'ASKING THE STATION DIRECTORY.') + '</p>') + '</div>';
    }
    if (html !== drawn) {
      drawn = html;
      var cut = html.indexOf('|<div>');
      $('fm-acts').innerHTML = cut < 0 ? html : html.slice(0, cut);
      $('fm-lists').innerHTML = cut < 0 ? '' : html.slice(cut + 1);
    }
    if (window.stations && stations.isOpen()) stations.paint();
  }

  /* ---------- the remote on the dial ---------- */
  function onScreen() { var p = layout.panel('FM'); return !!p && !p.classList.contains('off-roll'); }
  function enter() { focus = 'dial'; poke(); paint(); if (window.buttons) buttons.paint(); }
  function leave() { focus = ''; clearTimeout(idle); paint(); if (window.buttons) buttons.paint(); }
  function poke() { clearTimeout(idle); idle = setTimeout(function () { if (scan || (window.stations && stations.isOpen())) poke(); else leave(); }, IDLE_MS); }
  // RADIO in the button row, or Settings: bring the view up and put the remote on the dial
  function open() {
    loadTop();
    if (!onScreen()) { var o = layout.roller; if (channels.top() === 'MET' && !channels.isFull()) channels.roll(1); else channels.jump(o.indexOf('FM') - 1); }
    enter();
  }
  function hint() {
    if (!focus || touchOn()) return '';
    if (scan) return 'OK KEEP · BACK STOP';
    return focus === 'acts' ? '◀ ▶ PICK · OK PRESS · ▲ DIAL' : '◀ ▶ TUNE · OK ' + (active() && status !== 'blocked' ? 'DONE' : 'PLAY') + ' · ▼ MORE';
  }
  function busy() {
    return (window.boot && !boot.done()) || document.body.className === 'crt-off' || places.isOpen() || stations.isOpen() || settings.isOpen();
  }
  window.addEventListener('keydown', function (e) {
    if (!window.settings || busy()) return;
    var k = e.keyCode;
    if (k === 415 || k === 19 || k === 10252) return; // app.js, through playKey
    if (k === 427 || k === 428 || k === 33 || k === 34) { if (focus) { stopScan(); leave(); } return; } // the views roll
    if (!focus) {
      if (!(channels.isFull() && channels.top() === 'FM' && !buttons.active() && (k === 37 || k === 39 || k === 13))) return;
      enter();
    }
    e.stopImmediatePropagation(); e.preventDefault();
    poke();
    if (scan && (k === 13 || k === 10009)) { keep(); return; }
    if (k === 10009) { leave(); return; }
    if (focus === 'dial') {
      if (k === 37 || k === 39) { stopScan(); step(k === 37 ? -1 : 1); }
      else if (k === 13) { if (active() && status !== 'blocked') leave(); else if (cur) play(); else { top.retryAt = 0; loadTop(); } }
      else if (k === 40) { focus = 'acts'; act = 0; paint(); buttons.paint(); }
      else if (k === 38) leave();
    } else {
      var n = acts().length;
      if (k === 37) act = Math.max(0, act - 1);
      else if (k === 39) act = Math.min(n - 1, act + 1);
      else if (k === 38) focus = 'dial';
      else if (k === 40) { leave(); buttons.enter(); return; }
      else if (k === 13) { press(acts()[act].id); return; }
      paint(); buttons.paint();
    }
  }, true);
  function press(id) {
    var a = acts().filter(function (x) { return x.id === id; })[0], el = $('fm-acts').querySelector('[data-a="' + id + '"]');
    if (!a || a.off) return;
    if (el) el.classList.add('hit');
    setTimeout(function () { drawn = ''; a.run(); paint(); if (window.buttons) buttons.paint(); }, 150);
  }

  // A tap or a mouse click: a station on the dial or in a list plays, a button is pressed.
  function clicks() {
    var p = layout.panel('FM');
    p.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'), s = e.target.closest('[data-id]');
      if (b) { press(b.getAttribute('data-a')); return; }
      if (!s) return;
      var l = band(), i = at(l, s.getAttribute('data-id'));
      if (i >= 0) { stopScan(); play(l[i]); }
    });
  }

  // The TV pauses a hidden app; the stream would come back stale, so it starts anew.
  var wasOn = false;
  document.addEventListener('visibilitychange', function () {
    if (!window.tizen) return;
    if (document.hidden) { wasOn = active(); if (wasOn) stop(); } else if (wasOn) { wasOn = false; play(); }
  });

  document.addEventListener('DOMContentLoaded', function () {
    clicks(); paint();
    setInterval(function () { if (!(window.boot && !boot.done())) loadTop(); if (onScreen() || scan) paint(); }, 1000);
  });

  return { open: open, leave: leave, play: play, stop: stop, toggle: toggle, step: function (d) { stopScan(); step(d); }, hint: hint, focused: function () { return !!focus; }, paint: paint,
    playKey: playKey, yieldTo: yieldTo, search: search, top: function () { return top; }, here: here,
    saved: function () { return store.saved.slice(); }, isSaved: isSaved, toggleSave: toggleSave, max: MAX,
    current: function () { return cur; }, status: function () { return status; }, scanning: function () { return !!scan; }, scan: startScan,
    note: function () { return noteText; }, audio: function () { return audio; } };
})();
