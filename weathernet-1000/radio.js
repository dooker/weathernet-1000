/* Online radio (#45): W-08 FM, a view of its own next to W-02 (Spotify stays there, untouched). No login, no limit.

   Stations come from Radio Browser (radio-browser.info), a free open directory, no key: the most played ones in the
   country on the dial, and the search (stations.js). Each play is counted with its /url call, as its terms ask.

   The dial holds a band of stations: the saved ones first (★, up to 8), then the country's most played.
   COUNTRY under the dial picks the country; it stays until picked again, whatever the weather's place. The first time
   it is the weather place's country. Each country keeps its own saved stations and its own last station.
   Two of the countries are games, with a fixed list each (WORLDS): Fallout and GTA. They need no directory. It shows
   8 at a time; stepping past the edge turns to the next 8. RADIO in the button row (buttons.js) opens the view and
   puts the remote on the dial:
     dial      ◀ ▶ tune (the station plays once you rest on it), OK plays or, when it plays, is done, ▼ to the buttons
     buttons   PLAY / PAUSE · AUTO SEARCH · FIND STATION · SAVE / REMOVE · COUNTRY; ▲ back to the dial
     Back, or 20 s without a key, leaves. With FM at full height ◀ ▶ and OK go straight to the dial.
   AUTO SEARCH plays each station for 8 s and moves on, skipping silent ones, until OK keeps one.

   Radio and Spotify never sound at once on this TV: the one started last stops the other. After a restart the
   needle is back on the last station, silent: at start the sound is Spotify's, as before.
   Stored in localStorage 'wn_radio': {v: 1, land: {cc, name}, saved: [station with dial: the country's
   key it was saved under], lasts: {key: station}, picks: {key: how often the country was picked}}. */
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

  /* ---------- the country on the dial ---------- */
  var WORLD = { cc: '*', name: 'Worldwide' };
  // The games: fan-run streams, by Fallout.FM (Ogg only; the ids are the directory's) and GTARadio.net (own: not in the directory).
  var WORLDS = [
    { cc: '#fallout', name: 'Fallout', list: [
      ['6b19f49a-82fe-11e9-aa30-52543be04c81', 'Diamond City Radio', 'Fallout 4', 6],
      ['55aaac04-82fe-11e9-aa30-52543be04c81', 'Classical Radio', 'Fallout 4', 7],
      ['acc7011f-82fe-11e9-aa30-52543be04c81', 'Galaxy News Radio', 'Fallout 3', 2],
      ['f0ea00d3-82fe-11e9-aa30-52543be04c81', 'Radio New Vegas', 'New Vegas', 3],
      ['3073a98b-82fe-11e9-aa30-52543be04c81', 'Fallout 76 General', 'Fallout 76', 10],
      ['fa322a4b-82fd-11e9-aa30-52543be04c81', 'Fallout 76 Classical', 'Fallout 76', 9],
      ['16fb5e12-82ff-11e9-aa30-52543be04c81', 'Fallout 1 OST', 'Fallout', 5],
      ['048794b6-82ff-11e9-aa30-52543be04c81', 'Fallout 2 OST', 'Fallout 2', 4],
      ['cdda88a3-82fd-11e9-aa30-52543be04c81', 'Fallout.FM', 'All games', 1]
    ].map(function (x) { return { id: x[0], name: x[1], cc: '#fallout', country: '', tags: x[2], url: 'http://fallout.fm:8000/falloutfm' + x[3] + '.ogg', alt: '', codec: 'OGG', kbps: 0 }; }) },
    { cc: '#gta', name: 'GTA', list: [
      ['sa/k-jah', 'K-JAH West'], ['3/kjah', 'K-JAH'], ['lcs/kjah', 'K-JAH Radio'],
      ['5/channel-x', 'Channel X'], ['5/los-santos-rock-radio', 'Los Santos Rock Radio'], ['5/non-stop-pop-fm', 'Non-Stop-Pop FM'],
      ['5/radio-los-santos', 'Radio Los Santos'], ['5/west-coast-classics', 'West Coast Classics'], ['5/rebel-radio', 'Rebel Radio'],
      ['5/soulwax-fm', 'Soulwax FM'], ['5/east-los-fm', 'East Los FM'], ['5/the-blue-ark', 'The Blue Ark'], ['5/worldwide-fm', 'Worldwide FM'],
      ['5/flylo-fm', 'FlyLo FM'], ['5/the-lowdown-91-1', 'The Lowdown 91.1'], ['5/radio-mirror-park', 'Radio Mirror Park'],
      ['5/space-103-2', 'Space 103.2'], ['5/vinewood-boulevard-radio', 'Vinewood Boulevard'], ['5/the-lab', 'The Lab'],
      ['5/blonded-los-santos-97-8-fm', 'Blonded LS 97.8'], ['5/los-santos-underground-radio', 'LS Underground'],
      ['5/ifruit-radio', 'iFruit Radio'], ['5/still-slipping-los-santos', 'Still Slipping LS'], ['5/kult-fm', 'Kult FM'],
      ['5/music-locker-radio', 'Music Locker Radio'], ['5/motomami-los-santos', 'Motomami Los Santos'], ['5/media-player', 'Media Player'],
      ['5/west-coast-talk-radio', 'West Coast Talk Radio'], ['5/blaine-county-radio', 'Blaine County Radio'],
      ['4/liberty_rock', 'Liberty Rock Radio 97.8'], ['4/babylon', 'Tuff Gong Radio'], ['4/bobby_konders', 'Massive B 96.9'],
      ['4/the_vibe', 'The Vibe 98.8'], ['4/dance_mix', 'Electro Choc'], ['4/dance_rock', 'Radio Broker'], ['4/vladivostok', 'Vladivostok FM'],
      ['4/ny_classics', 'The Classics 104.1'], ['4/beat_95', 'The Beat 102.7'], ['4/hardcore', 'Liberty City Hardcore'],
      ['4/k109_the_studio', 'K109 The Studio'], ['4/fusion_fm', 'Fusion FM'], ['4/afro_beat', 'International Funk 99'],
      ['4/jazz_nation', 'Jazz Nation Radio 108.5'], ['4/ramjamfm', 'Ram Jam FM'], ['4/san_juan_sounds', 'San Juan Sounds'],
      ['4/classical_ambient', 'The Journey'], ['4/meditation', 'Self Actualization FM'], ['4/vcfm', 'Vice City FM'],
      ['4/lazlow', 'Integrity 2.0'], ['4/wktt', 'We Know The Truth'], ['4/plr', 'Public Liberty Radio'],
      ['6/vicecity', 'Vice City FM'], ['6/flash', 'Flash FM'], ['6/vrock', 'V-Rock'], ['6/emotion', 'Emotion 98.3'], ['6/vcrr', 'VCRR'],
      ['6/worldwide', 'Worldwide FM'], ['6/kaleidoscope', 'Kaleidoscope FM'], ['6/circoloco', 'CircoLoco Records'], ['6/honey', 'Honey FM'],
      ['6/dirtysouth', 'Dirty South Classics'], ['6/chamber', 'The Chamber 106.6'], ['6/vault', 'The Vault Radio'], ['6/stockyard', 'Stockyard FM'],
      ['6/backcountry', 'Back Country'], ['6/mudclub', 'Mud Club Radio'], ['6/gloriana', 'Gloriana Blues Radio'],
      ['6/jazz', 'Leonida Jazz Radio'], ['6/onu', 'Radio On-U'], ['6/afrobank', 'AfroBank FM'], ['6/cocoteo', 'Cocoteo FM'],
      ['6/laola', 'Radio La Ola'], ['6/symphony', 'Symphony FM'], ['6/sniper', 'The Sniper of La Perle'],
      ['6/wipe', 'The Wipe Talk Radio'], ['6/wktt', 'WKTT Talk Radio'],
      ['sa/radio-los-santos', 'Radio Los Santos'], ['sa/k-dst', 'K-DST'], ['sa/bounce-fm', 'Bounce FM'], ['sa/k-rose', 'K Rose'],
      ['sa/playback-fm', 'Playback FM'], ['sa/radio-x', 'Radio X'], ['sa/csr', 'CSR 103.9'], ['sa/master-sounds', 'Master Sounds'],
      ['sa/sfur', 'SF-UR'], ['sa/wctr', 'WCTR'],
      ['vc/flash', 'Flash FM'], ['vc/emotion', 'Emotion 98.3'], ['vc/vrock', 'V-Rock'], ['vc/wave', 'Wave 103'], ['vc/fever', 'Fever 105'],
      ['vc/wild', 'Wildstyle'], ['vc/espant', 'Radio Espantoso'], ['vc/kchat', 'K-Chat'], ['vc/vcpr', 'VCPR']
    ].map(function (x) {
      return { id: 'gta:' + x[0], own: true, name: x[1], cc: '#gta', country: 'GTA', url: 'https://audio.gtaradio.net/' + x[0], alt: '', codec: 'MP3', kbps: 128,
        tags: { sa: 'San Andreas', vc: 'Vice City', 3: 'GTA III', lcs: 'Liberty City Stories', 4: 'GTA IV', 5: 'GTA V', 6: 'GTA VI' }[x[0].split('/')[0]] };
    }) }
  ];
  function worldOf(cc) { return WORLDS.filter(function (w) { return w.cc === cc; })[0] || null; }
  function land() { // the picked one; until the first station list is in, the weather place's
    if (store.land) return store.land;
    var n = here();
    return n ? { cc: codeOf(n), name: n } : WORLD;
  }
  function keyOf(l) { return l.cc || l.name; }
  function inLand(l) { return l.cc === '*' ? '' : (l.cc ? 'countrycode=' + l.cc : 'country=' + encodeURIComponent(l.name)) + '&'; }

  // Every country with stations, for the panel (stations.js); the directory's counts are asked for once.
  var lands = null;
  function countries() {
    if (lands) return Promise.resolve(lands);
    codeOf('');
    return api('/json/countrycodes?hidebroken=true').then(function (j) {
      lands = j.filter(function (x) { return /^[A-Z]{2}$/.test(x.name) && x.stationcount > 0; })
        .map(function (x) { return { cc: x.name, name: landName({ countrycode: x.name, country: x.name }), n: x.stationcount }; })
        .sort(function (a, b) { return a.name.localeCompare(b.name); });
      return lands;
    });
  }
  // The frequently used ones (★), for the top of the panel's list: Finland, Estonia and the games are there from
  // the start, then the one on the dial, those with stations of theirs and the weather's. The most often picked come first.
  var SEEDS = ['FI', 'EE', '#fallout', '#gta'];
  function usedLands() {
    var out = [], l = land(), n = here();
    function add(cc, name) { if (cc && name && !out.some(function (x) { return x.cc === cc; })) out.push({ cc: cc, name: name }); }
    function named(k) { var w = worldOf(k); if (w) add(k, w.name); else if (k === '*') add('*', WORLD.name); else if (/^[A-Z]{2}$/.test(k)) add(k, landName({ countrycode: k, country: k })); }
    SEEDS.forEach(named);
    if (l.cc !== '*') add(l.cc, l.name);
    Object.keys(store.picks).concat(Object.keys(store.lasts), store.saved.map(dialOfStation)).forEach(named);
    if (n) add(codeOf(n), n);
    return out.map(function (x, i) { return { l: x, n: store.picks[x.cc] || 0, i: i }; })
      .sort(function (a, b) { return b.n - a.n || a.i - b.i; }).map(function (x) { return x.l; });
  }
  function setLand(l) {
    if (keyOf(l) === keyOf(land())) { store.land = { cc: l.cc, name: l.name }; write(); return; }
    var was = active() || resume;
    stop();
    store.land = { cc: l.cc, name: l.name };
    if (l.cc) store.picks[l.cc] = (store.picks[l.cc] || 0) + 1;
    write();
    top.list = [];
    cur = store.lasts[keyOf(l)] || savedHere()[0] || null;
    say2('RADIO COUNTRY: ' + l.name.toUpperCase());
    loadTop();
    if (was && cur) play(); else resume = was; // it was playing: the new country plays as soon as its stations are in
    paint();
  }

  var resume = false;
  var top = { list: [], country: null, key: null, at: 0, busy: false, failed: false, retryAt: 0 };
  function loadTop() {
    var l = land(), c = keyOf(l), w = worldOf(c);
    if (w) { // a game: its list is here
      if (top.list === w.list) return;
      top.key = c; top.country = w.name; top.failed = false; top.at = Date.now(); top.list = w.list;
      if (!cur) cur = store.lasts[c] || savedHere()[0] || w.list[0];
      if (resume) play();
      paint();
      return;
    }
    if (top.busy || (top.key === c && (top.failed ? Date.now() < top.retryAt : Date.now() - top.at < DAY_MS))) return;
    if (top.key !== c) top.list = [];
    if (!cur) cur = store.lasts[c] || savedHere()[0] || null;
    top.busy = true; top.key = c; top.country = l.cc === '*' ? '' : l.name;
    api('/json/stations/search?' + inLand(l) + 'limit=100' + LIST).then(function (j) {
      if (j.length || l.cc === '*') return j;
      return api('/json/stations/search?limit=100' + LIST); // no station in this country: the world's
    }).then(function (j) {
      top.busy = false;
      if (keyOf(land()) !== c) { loadTop(); return; } // another country was picked meanwhile
      if (!store.land && l.cc !== '*') { store.land = l; write(); } // from here on only the viewer changes it
      if (top.failed) say2('STATION DIRECTORY BACK ONLINE');
      top.key = c; top.country = l.cc === '*' ? '' : l.name; // a game may have been on the dial meanwhile
      top.failed = false; top.at = Date.now(); top.list = tidy(j).slice(0, BAND);
      if (!cur) cur = band()[0] || null;
      if (resume && cur) play();
      paint();
    }, function () {
      top.busy = false;
      if (keyOf(land()) !== c) { loadTop(); return; }
      top.key = c;
      if (!top.failed) say2('STATION DIRECTORY DARK · RETRYING');
      top.failed = true; top.retryAt = Date.now() + DIR_RETRY_MS;
      paint();
    });
  }

  // The search: by name, genre and country; the dial's country first, then the games, then the most played.
  function search(q) {
    var e = encodeURIComponent(q), low = q.toLowerCase(), asks = ['name=' + e, 'tag=' + e.toLowerCase()];
    codeOf('');
    var named = Object.keys(codes).filter(function (n) { return low.length > 2 && n.indexOf(low) === 0; })[0];
    if (named) asks.unshift('countrycode=' + codes[named]);
    var failed = 0, word = plain(q), games = word.length < 2 ? [] : [].concat.apply([], WORLDS.map(function (w) { return w.list; }))
      .filter(function (s) { return plain(s.name).indexOf(word) >= 0 || plain(s.tags + s.country).indexOf(word) >= 0; });
    return Promise.all(asks.map(function (a) {
      return api('/json/stations/search?' + a + '&limit=60' + LIST).catch(function () { failed++; return []; });
    })).then(function (got) {
      if (failed === asks.length && !games.length) throw new Error('directory offline');
      var mine = land().cc, all = games.concat(tidy([].concat.apply([], got)).filter(function (s) { return at(games, s.id) < 0; }));
      return all.filter(function (s) { return s.cc === mine; }).concat(all.filter(function (s) { return s.cc !== mine; })).slice(0, 40);
    });
  }

  /* ---------- saved stations ---------- */
  function valid(s) { return !!s && typeof s.id === 'string' && typeof s.name === 'string' && /^https?:/.test(s.url || ''); }
  var store = (function () {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.v === 1 && Array.isArray(s.saved)) {
        var lasts = {}, l = s.land;
        if (valid(s.last)) lasts[s.last.cc] = s.last; // from before the countries
        Object.keys(s.lasts || {}).forEach(function (k) { if (valid(s.lasts[k])) lasts[k] = s.lasts[k]; });
        var picks = {};
        Object.keys(s.picks || {}).forEach(function (k) { if (s.picks[k] > 0) picks[k] = +s.picks[k]; });
        return { v: 1, saved: s.saved.filter(valid), lasts: lasts, picks: picks, land: l && typeof l.name === 'string' && typeof l.cc === 'string' ? { cc: l.cc, name: l.name } : null };
      }
    } catch (e) { /* unreadable: start over */ }
    return { v: 1, saved: [], lasts: {}, picks: {}, land: null };
  })();
  function dialOfStation(s) { return s.dial || s.cc; }
  function savedHere() { var k = keyOf(land()); return store.saved.filter(function (s) { return dialOfStation(s) === k; }); }
  function write() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* storage full or blocked */ } }
  function at(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return i; return -1; }
  function isSaved(id) { return at(savedHere(), id) >= 0; }
  // true when it is saved or removed; false when this country's 8 places are taken
  function toggleSave(s) {
    var h = savedHere(), i = at(h, s.id);
    if (i >= 0) { store.saved.splice(store.saved.indexOf(h[i]), 1); say2('STATION REMOVED: ' + s.name.toUpperCase()); }
    else if (h.length >= MAX) { note(MAX + ' SAVED ALREADY · REMOVE ONE FIRST'); say2('NO ROOM: ' + MAX + ' STATIONS SAVED'); return false; }
    else { var c = JSON.parse(JSON.stringify(s)); c.dial = keyOf(land()); store.saved.push(c); say2('STATION SAVED: ' + s.name.toUpperCase()); }
    write(); paint();
    return true;
  }

  /* ---------- the band on the dial ---------- */
  var cur = store.land ? store.lasts[keyOf(store.land)] || savedHere()[0] || null : null; // the station under the needle
  function band() {
    var b = savedHere();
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
    status = 'tuning'; redial = 0; mine = true; resume = false; startedAt = Date.now();
    store.lasts[keyOf(land())] = cur; write();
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
      if (fresh || s.own) { given(s); return; }
      // the address may have changed since it was saved: ask the directory for the one it has now
      var me = audio = {}; me.pause = me.removeAttribute = me.load = function () {}; // holds the place while asking
      api('/json/stations/byuuid/' + encodeURIComponent(s.id)).then(function (j) {
        if (me !== audio) return;
        var n = j[0] && playable(j[0]) ? station(j[0]) : null;
        if (!n || urls.indexOf(n.url) >= 0 || n.url === s.url) { given(s); return; }
        s.url = n.url; s.alt = n.alt;
        store.saved.concat(Object.keys(store.lasts).map(function (k) { return store.lasts[k]; })).forEach(function (x) { if (x.id === s.id) { x.url = n.url; x.alt = n.alt; } });
        write();
        tune(s, [n.url, n.alt].filter(Boolean), true);
      }, function () { if (me === audio) given(s); });
    }
    a.addEventListener('playing', function () {
      if (a !== audio) return;
      clearTimeout(tuneTimer);
      moved = a.currentTime; movedAt = Date.now();
      if (!played) {
        played = true;
        if (status !== 'lost') { say2('ON AIR: ' + s.name.toUpperCase()); if (!s.own) api('/json/url/' + encodeURIComponent(s.id)).catch(function () {}); } // counts the play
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

  function stop() { resume = false; clearTimeout(stepTimer); stopScan(); drop(); if (status !== 'off') set('off'); }
  function toggle() { if (active() && status !== 'blocked') { stop(); say2('RADIO SILENT'); } else play(); }

  /* ---------- sharing the sound with Spotify (app.js) ---------- */
  function hushSpotify() {
    speaker.wantPlay = false; speaker.wantAlbum = null; // a player still warming up doesn't take the sound any more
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
      { id: 'save', label: cur && isSaved(cur.id) ? 'REMOVE ★' : 'SAVE ★', off: !cur, run: function () { stopScan(); if (cur) toggleSave(cur); } },
      { id: 'land', label: 'COUNTRY', run: function () { stations.open({ mode: 'land' }); } }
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
    return [[cur.tags, cur.country === land().name ? '' : cur.country, [cur.codec, cur.kbps ? cur.kbps + 'K' : ''].filter(Boolean).join(' ')].filter(Boolean).join(' · '), ''];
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
    $('fm-count').textContent = land().name + (top.failed && !top.list.length && b.length ? ' · DIRECTORY OFFLINE' : '');
    if (b.length) $('fm-count').textContent += ' · STATION ' + (i + 1) + ' OF ' + b.length;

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
      html += '|' + '<div><div class="lv-head">SAVED ★ ' + savedHere().length + ' / ' + MAX + '</div>' + (savedHere().map(row).join('') || '<p>NOTHING SAVED YET. SAVE ★ KEEPS THE STATION UNDER THE NEEDLE HERE.</p>') + '</div>' +
        '<div><div class="lv-head">' + (worldOf(top.key) ? 'STATIONS' : 'MOST PLAYED') + (top.country ? ' · ' + esc(top.country) : '') + '</div>' +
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
    playKey: playKey, yieldTo: yieldTo, search: search, top: function () { return top; }, land: land, setLand: setLand, countries: countries, usedLands: usedLands, world: WORLD, worldOf: worldOf,
    saved: savedHere, isSaved: isSaved, toggleSave: toggleSave, max: MAX,
    current: function () { return cur; }, status: function () { return status; }, scanning: function () { return !!scan; }, scan: startScan,
    note: function () { return noteText; }, audio: function () { return audio; } };
})();
