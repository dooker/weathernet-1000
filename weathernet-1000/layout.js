/* Screen structure of the WeatherNet 1000 console (1920x1080 stage).

    badge     ┌───────────────────────────────────────────┐
   ┌──────────┐│ slot W-01 ── view MET  (weather)          │
   │ SIDEBAR  ││                                           │
   │ 7-day    │├───────────────────────────────────────────┤
   │ log      ││ slot W-02 ── view TV   (Spotify on the TV)│
   │ sys      ││                                           │
   └──────────┘└───────────────────────────────────────────┘

   - SIDEBAR: fixed on the left. Its markup stays in index.html; it is listed here so the whole screen is in one place.
   - SLOTS:   the places on the right that hold a view, top and bottom.
   - VIEWS:   everything that can fill a slot. id is the view's short name, shown as the tag in its header.
   - LAYOUT:  which view sits in which slot, in slot order.

   layout.build() makes the panels from this data before app.js runs, so app.js finds its elements by id
   as before. A new view: add it to VIEWS, then put its id into LAYOUT (or, later, into a second page). */
'use strict';
var layout = (function () {
  var SIDEBAR = {
    id: 'SIDE', x: 36, y: 36, w: 400, h: 1008,
    badge: 'above the bordered box, full width (#31)',
    parts: ['7-day outlook', 'log', 'system rows (LINK, POS, SYNC, AUDIO)', 'grille']
  };

  var SLOTS = [
    { id: 'W-01', x: 480, y: 36, w: 1404, h: 480 },
    { id: 'W-02', x: 480, y: 536, w: 1404, h: 508 }
  ];
  if (/[?&]buttons\b/.test(location.search)) SLOTS[1].h = 460; // the button row example (#17, buttons.js) needs room below; the sidebar keeps its full height

  var VIEWS = {
    MET: {
      id: 'MET', name: 'Weather', source: 'Open-Meteo',
      title: '<span id="place" class="ptitle">LOCATING</span>',
      tag: '<span class="ptag">MET</span>',
      body:
        '<div class="now">' +
          '<div id="hero-icon" class="hero-icon"></div>' +
          '<div id="hero-temp" class="hero-temp">--</div>' +
          '<div class="clockbox"><div id="clock-time" class="clock-time">--:--</div><div id="clock-date" class="clock-date"></div></div>' +
        '</div>' +
        '<div id="hero-line" class="hero-line"></div>' +
        '<div id="hero-stats" class="hero-stats"></div>' +
        '<svg id="trace" class="trace" viewBox="0 0 1300 100" preserveAspectRatio="none"></svg>'
    },
    TV: {
      id: 'TV', name: 'Music on this TV', source: 'Spotify (Web API + Web Playback SDK)',
      title: '<span id="operator" class="ptitle">NO UPLINK</span>', // the linked Spotify account, like W-01's place
      tag: '<span id="vol-num" class="pvol"></span><span class="ptag">AUD</span>', // the playing device's volume (#32)
      body:
        '<div id="track" class="track">—</div>' +
        '<div class="music-mid">' + // track info as label rows on the left, the wave on the right (#32)
          '<div class="trows">' +
            '<div class="trow"><span>SOURCE</span><span id="row-source"></span></div>' +
            '<div class="trow"><span>OPERATOR</span><span id="row-operator"></span></div>' +
            '<div class="trow"><span>ARCHIVE</span><span id="row-archive"></span></div>' +
          '</div>' +
          '<svg id="wave" class="wave" viewBox="0 0 1300 180" preserveAspectRatio="none"></svg>' +
        '</div>' +
        '<div id="link-steps" class="link-steps"></div><div id="link-qr" class="link-qr"></div>' + // the QR link (#8)
        '<div class="music-foot"><div id="track-meta" class="track-meta"></div><div id="track-time" class="track-time"></div></div>'
    }
  };

  var LAYOUT = ['MET', 'TV'];

  function build() {
    var stage = document.getElementById('stage'), before = document.getElementById('status');
    SLOTS.forEach(function (slot, i) {
      var v = VIEWS[LAYOUT[i]];
      if (!v) return;
      var s = document.createElement('section');
      s.className = 'panel view-' + v.id.toLowerCase();
      s.setAttribute('data-slot', slot.id);
      s.setAttribute('data-view', v.id);
      s.style.left = slot.x + 'px'; s.style.top = slot.y + 'px';
      s.style.width = slot.w + 'px'; s.style.height = slot.h + 'px';
      s.innerHTML =
        '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>' +
        '<div class="ph"><span class="pid">' + slot.id + '</span>' + v.title + '<span class="ruler"></span>' + v.tag + '</div>' +
        v.body;
      stage.insertBefore(s, before);
    });
  }

  return {
    sidebar: SIDEBAR, slots: SLOTS, views: VIEWS, layout: LAYOUT, build: build,
    // the panel showing a view, or null when it isn't on screen
    panel: function (id) { return document.querySelector('.panel[data-view="' + id + '"]'); }
  };
})();
layout.build();
