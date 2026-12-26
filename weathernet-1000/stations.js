/* FIND STATION (#45): the radio's station panel, in the position panel's box and with its keyboard (places.js).
   Nothing typed: the saved stations, then the most played in the place's country. Typing searches by itself, by
   name, genre and country (radio.search).
   opts.mode 'land': the same panel picks the dial's COUNTRY instead: the frequently
   used ones (★), worldwide, then all, A to Z.
   Keyboard: ▶ past its edge goes to the list. In the list: OK plays, ▶ saves or removes (★), ◀ or Back returns. */
'use strict';
var stations = (function () {
  var ROWS = 8, MAXLEN = 30, KB = places.keyboard;
  var wrap = null, opts = {}, text = '', found = [], sel = -1, first = 0, row = 1, col = 0, unit = 0, timer = 0, req = 0, words = ['', ''];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function q(s) { return wrap.querySelector(s); }
  function typed() { return text.trim(); }
  function touchOn() { return !!(window.touch && touch.on); }

  function byLand() { return opts.mode === 'land'; }
  function plain(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  var lands = [], landsDown = false;
  function askLands() {
    landsDown = false;
    radio.countries().then(function (l) { lands = l; paint(); }, function () { landsDown = true; paint(); });
  }
  function shownLands() {
    var used = radio.usedLands(), t = plain(typed()), all = used.concat(used.some(function (l) { return l.cc === '*'; }) ? [] : [radio.world])
      .concat(lands.filter(function (l) { return !used.some(function (u) { return u.cc === l.cc; }); }));
    return !t ? all : all.filter(function (l) { return plain(l.name).split(/[\s-]+/).some(function (w) { return w.indexOf(t) === 0; }) || plain(l.name).indexOf(t) === 0 || l.cc.toLowerCase() === t; });
  }
  function landRow(l, i, freq) {
    var f = freq.some(function (x) { return x.cc === l.cc; });
    var w = radio.worldOf(l.cc), use = l.cc === radio.land().cc, n = w ? w.list.length : (lands.filter(function (x) { return x.cc === l.cc; })[0] || {}).n;
    return '<div class="row' + (i === sel ? ' on' : '') + '" data-i="' + i + '"><span class="st-star mk' + (f ? ' yes' : '') + '">' + (f ? '★' : '') + '</span><span class="nm">' + esc(l.name) + '</span>' +
      '<span class="ps">' + (use ? '● On the dial' : n ? n + (n === 1 ? ' station' : ' stations') : '') + '</span></div>';
  }

  function shown() {
    if (byLand()) return shownLands();
    if (typed()) return found;
    var s = radio.saved();
    return s.concat(radio.top().list.filter(function (x) { return !radio.isSaved(x.id); }));
  }
  function status(t, cls) { words = [t, cls || '']; }
  function idleWords() {
    var t = radio.top();
    if (byLand()) {
      if (landsDown) status('Directory offline · Search to retry', 'warn');
      else if (!lands.length) status('Asking the station directory', 'busy');
      else if (typed()) { var n = shown().length; status(n ? '▶ to choose' : 'No country by that name', n ? '' : 'warn'); }
      else status('▶ for the list', 'idle');
      return;
    }
    if (t.list.length) status('▶ for the list', 'idle');
    else if (t.failed) status('Directory offline · retrying', 'warn');
    else status('Asking the station directory', 'busy');
  }

  function paint() {
    if (!wrap) return;
    if (!typed() || byLand()) idleWords();
    var list = shown(), playing = radio.current(), on = radio.status() === 'on', c = radio.top().country;
    if (sel >= list.length) sel = list.length - 1;
    if (sel >= 0) first = Math.max(Math.min(first, sel), sel - ROWS + 1);
    first = Math.max(0, Math.min(first, list.length - ROWS));
    q('.st-in').textContent = text;
    var f = q('.pl-field'); f.scrollLeft = f.scrollWidth;
    var n = radio.note();
    q('.pl-st').textContent = n || words[0]; q('.pl-st').className = 'pl-st ' + (n ? 'warn' : words[1]);
    q('.st-lh').textContent = !list.length ? '' : (byLand() ? (typed() ? 'Countries' : 'Frequent ★, then all') : typed() ? 'Stations' : (radio.saved().length ? 'Saved ★, then most played' : 'Most played' + (c ? ' in ' + c : ''))) +
      (list.length > ROWS ? ' · ' + (first + 1) + '–' + (first + ROWS) + ' of ' + list.length : '');
    var freq = byLand() ? radio.usedLands() : [];
    var html = list.slice(first, first + ROWS).map(function (s, i) {
      if (byLand()) return landRow(s, first + i, freq);
      var here = playing && playing.id === s.id && on, sv = radio.isSaved(s.id);
      return '<div class="row' + (first + i === sel ? ' on' : '') + '" data-i="' + (first + i) + '"><span class="st-star' + (sv ? ' yes' : '') + '">' + (sv ? '★' : '☆') + '</span>' +
        '<span class="nm">' + esc(s.name) + '</span><span class="ar">' + esc([typed() || s.country !== c ? s.country : '', s.tags].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="ps">' + (here ? '● On air' : '') + '</span></div>';
    }).join('');
    var box = q('.pl-list');
    if (box.getAttribute('data-h') !== html) {
      box.innerHTML = html; box.setAttribute('data-h', html);
      [].forEach.call(box.querySelectorAll('.ar'), function (el) { if (el.scrollWidth > el.clientWidth && el.clientWidth < 80) el.textContent = ''; }); // no room for more than a letter or two
    }
    [].forEach.call(wrap.querySelectorAll('.key'), function (k) { k.classList.toggle('on', sel < 0 && +k.getAttribute('data-r') === row && +k.getAttribute('data-i') === col); });
    wrap.classList.toggle('in-list', sel >= 0);
    q('.pl-keys').innerHTML = touchOn() && byLand() ? 'Tap a country &nbsp;·&nbsp; Swipe down closes' : touchOn() ? 'Tap a station to play it &nbsp;·&nbsp; Tap ★ to save it &nbsp;·&nbsp; Swipe down closes' : sel < 0 ?
      '◀ ▶ ▲ ▼ Move &nbsp;·&nbsp; OK Type &nbsp;·&nbsp; ▶ past the keys: the list &nbsp;·&nbsp; Back ' + (opts.backTo ? 'to ' + esc(opts.backTo) : 'close') :
      byLand() ? '▲ ▼ Move &nbsp;·&nbsp; OK Pick &nbsp;·&nbsp; ◀ Keyboard' : '▲ ▼ Move &nbsp;·&nbsp; OK Play &nbsp;·&nbsp; ▶ Save or remove ★ &nbsp;·&nbsp; ◀ Keyboard';
  }

  // Searches by itself 350 ms after the last letter; an answer to an older text is dropped.
  function changed() {
    sel = -1; first = 0; clearTimeout(timer); req++; found = [];
    if (byLand()) { paint(); return; } // the whole list is here: it filters at once
    if (typed().length >= 2) { status('Searching the airwaves', 'busy'); timer = setTimeout(run, 350); }
    else if (typed()) status('Type at least 2 letters', 'idle');
    paint();
  }
  function run() {
    clearTimeout(timer);
    if (byLand()) { if (landsDown) { askLands(); paint(); } return; }
    var my = ++req;
    if (typed().length < 2) return;
    status('Searching the airwaves', 'busy'); paint();
    radio.search(typed()).then(function (list) {
      if (my !== req || !wrap) return;
      found = list;
      status(list.length ? list.length + (list.length === 1 ? ' station' : ' stations') + ' · ▶ to choose' : 'No station by that name or genre', list.length ? '' : 'warn');
      paint();
    }, function () {
      if (my !== req || !wrap) return;
      status('Directory offline · Search to retry', 'warn'); paint();
    });
  }
  function type(ch) { if (text.length < MAXLEN && !(ch === ' ' && (!text || text.slice(-1) === ' '))) { text += ch; changed(); } }
  function del() { if (text) { text = text.slice(0, -1); changed(); } }
  function press(k) {
    if (k === 'back') close();
    else if (k === 'del') del();
    else if (k === 'clr') { if (text) { text = ''; changed(); } }
    else if (k === 'go') { if (shown().length && !(byLand() && landsDown)) { sel = 0; paint(); } else run(); }
    else type(k);
  }
  function flash() {
    var el = q('.key[data-r="' + row + '"][data-i="' + col + '"]');
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  }
  function pick(i) {
    var s = shown()[i];
    if (byLand()) { if (s) { close(); radio.setLand(s); } return; }
    if (s) { close(); radio.stop(); radio.play(s); }
  }
  // ★ on a row: the row keeps the focus, wherever saving moved it in the list
  function star(i) {
    var s = shown()[i];
    if (!s) return;
    radio.toggleSave(s);
    if (sel >= 0) shown().forEach(function (x, k) { if (x.id === s.id) sel = k; });
    paint();
  }

  function key(k) {
    if (sel >= 0) {
      if (k === 38) { if (sel > 0) sel--; }
      else if (k === 40) { if (sel < shown().length - 1) sel++; }
      else if (k === 13) { pick(sel); return; }
      else if (k === 39) { if (!byLand()) star(sel); return; }
      else if (k === 37 || k === 10009) sel = -1;
      paint(); return;
    }
    if (k === 10009) { close(); return; }
    if (k === 8) { del(); return; }
    if (k === 13) { flash(); press(KB[row][col].k); return; }
    if (k === 37 && col > 0) { col--; unit = KB[row][col].u; }
    else if (k === 39) { if (col < KB[row].length - 1) { col++; unit = KB[row][col].u; } else if (shown().length) sel = first; }
    else if ((k === 38 && row > 0) || (k === 40 && row < KB.length - 1)) {
      row += k === 38 ? -1 : 1;
      KB[row].forEach(function (x, i) { if (unit >= x.u && unit < x.u + x.w) col = i; });
    }
    paint();
  }

  // opts: crumb (header text), backTo (what Back returns to), onClose()
  function open(o) {
    if (wrap) return;
    opts = o || {}; text = ''; found = []; sel = -1; first = 0; row = 1; col = 0; unit = 0;
    if (byLand()) askLands();
    wrap = document.createElement('div');
    wrap.className = 'pl st';
    wrap.innerHTML =
      '<section class="panel pl-box"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>' +
        '<div class="ph"><span class="pid">SYS</span><span class="ptitle">' + esc(opts.crumb || (byLand() ? 'Radio country' : 'Find station')) + '</span><span class="ruler"></span><span class="ptag">FM</span></div>' +
        '<div class="pl-cols"><div class="pl-left"><div class="pl-q">' + (byLand() ? 'Country' : 'Station, genre or country') + '</div>' +
          '<div class="pl-field"><span class="st-in"></span><i class="pl-caret"></i></div><div class="pl-st"></div>' +
          '<div class="pl-kb">' + places.keyboardHTML() + '</div></div>' +
          '<div class="pl-right"><div class="pl-q st-lh"></div><div class="pl-list"></div></div></div>' +
        '<div class="pl-keys"></div></section>';
    document.getElementById('stage').appendChild(wrap);
    wrap.addEventListener('click', function (e) {
      var k = e.target.closest('.key'), r = e.target.closest('.row');
      if (k) { row = +k.getAttribute('data-r'); col = +k.getAttribute('data-i'); unit = KB[row][col].u; sel = -1; flash(); press(KB[row][col].k); if (wrap) paint(); }
      else if (r && !byLand() && e.target.closest('.st-star')) star(+r.getAttribute('data-i'));
      else if (r) pick(+r.getAttribute('data-i'));
    });
    paint();
  }
  function close() {
    if (!wrap) return;
    clearTimeout(timer); req++;
    wrap.parentNode.removeChild(wrap); wrap = null;
    if (opts.onClose) opts.onClose();
  }

  // Open, it takes every key but Play. A real keyboard types straight in.
  var TYPE = /^[0-9A-Za-zÅÄÖåäöÉéÜü' ,.\-]$/;
  window.addEventListener('keydown', function (e) {
    if (!wrap || e.keyCode === 415 || e.keyCode === 19 || e.keyCode === 10252) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key && TYPE.test(e.key)) { type(e.key.toUpperCase()); return; }
    key(e.keyCode);
  }, true);

  return { open: open, close: close, paint: paint, isOpen: function () { return !!wrap; } };
})();
