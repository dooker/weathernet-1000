/* Screen structure of the WeatherNet 1000 console (1920x1080 stage).

    badge     ┌───────────────────────────────────────────┐
   ┌──────────┐│ slot W-01 ── view MET  (weather)          │
   │ SIDEBAR  ││                                           │
   │ 7-day    │├───────────────────────────────────────────┤
   │ log      ││ slot W-02 ── view TV   (Spotify on the TV)│
   │ sys      ││                                           │
   └──────────┘└───────────────────────────────────────────┘

   - SIDEBAR: fixed on the left: the 7-day outlook, the log and the clock. Its markup stays in index.html; it is
              listed here so the whole screen is in one place.
   - SLOTS:   the places on the right that hold a view, top and bottom.
   - VIEWS:   everything that can fill a slot. id is the view's short name, shown as the tag in its header.
   - ROLLER:  every view on one loop, top to bottom (#13, decided 2026-12-12). Two show at a time, in the top
              and bottom slots; MET and AUD (TV) are home. CH ▲▼ roll it one view a press (channels.js).
   - LAYOUT:  the home views, in slot order.

   layout.build() makes every view's panel from this data before app.js runs, so app.js finds its elements by
   id as before. The panels sit in one clipping box (.roller) over both slots, each moved into its slot with a
   transform; panels off screen wait hidden (.off-roll). Both slots are the same height, so a view looks the same
   in either. A new view: add it to VIEWS (its pid is the W-number in its header) and put its id into ROLLER.
   Live views (RAD, AIR, AUR, ORB, SEI) draw themselves: live/*.js. */
'use strict';
var layout = (function () {
  var SIDEBAR = {
    id: 'SIDE', x: 36, y: 36, w: 400, h: 1008,
    badge: 'above the bordered box, full width (#31)',
    parts: ['7-day outlook', 'log', 'clock (time and date at the place)', 'grille'] // LINK, POS, SYNC: in MET; AUDIO: in AUD
  };

  var SLOTS = [
    { id: 'TOP', x: 480, y: 36, w: 1404, h: 470 },
    { id: 'BOTTOM', x: 480, y: 526, w: 1404, h: 470 } // ends above the button row (#17, buttons.js); the sidebar keeps its full height
  ];
  var STEP = SLOTS[1].y - SLOTS[0].y; // one roll: a slot and the gap under it
  var PAD = 10; // the roller box reaches this far past the slots, so the corners' glow isn't cut
  var FULL_H = SLOTS[1].y + SLOTS[1].h - SLOTS[0].y; // a view expanded over both slots (channels.js, ▲)

  var VIEWS = {
    MET: {
      id: 'MET', name: 'Weather', source: 'Open-Meteo',
      title: '<span id="place" class="ptitle">LOCATING</span>',
      tag: '<span class="ptag">MET</span>',
      body:
        '<div class="now">' +
          '<div id="hero-icon" class="hero-icon"></div>' +
          '<div id="hero-temp" class="hero-temp">--</div>' +
          '<div class="met-sys">' + // the weather link's state, moved here from the sidebar (the clock went there)
            '<div class="sys-row"><span>LINK</span><span id="sys-link">—</span></div>' +
            '<div class="sys-row"><span>POS</span><span id="sys-pos">—</span></div>' +
            '<div class="sys-row"><span>SYNC</span><span id="sys-sync">—</span></div>' +
          '</div>' +
        '</div>' +
        '<div id="hero-line" class="hero-line"></div>' +
        '<div id="hero-stats" class="hero-stats"></div>' +
        '<svg id="trace" class="trace" viewBox="0 0 1300 100" preserveAspectRatio="none"></svg>' +
        '<div id="met-week" class="met-week"></div>' // the 7 days side by side, shown at full height (▲, app.js renderWeek)
    },
    TV: {
      id: 'TV', name: 'Music on this TV', source: 'Spotify (Web API + Web Playback SDK)',
      title: '<span id="operator" class="ptitle">NO UPLINK</span>', // the linked Spotify account, like W-01's place
      // the audio state (moved here from the sidebar), the playing device's volume (#32), the tag
      tag: '<span class="pstate"><span>AUDIO</span><span id="sys-audio">—</span></span><span id="vol-num" class="pvol"></span><span class="ptag">AUD</span>',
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
        // at full height (▲): the cover as moving dots (cover.js), the track's details and the queue (app.js renderAudFull)
        '<div class="aud-full"><canvas id="aud-cover" class="aud-cover" width="432" height="432"></canvas>' +
          '<div id="aud-info" class="aud-info"></div><div class="aud-next"><div class="lv-head">UP NEXT</div><div id="aud-next" class="lv-list"></div></div></div>' +
        '<div id="link-steps" class="link-steps"></div><div id="link-qr" class="link-qr"></div>' + // the QR link (#8)
        '<div class="music-foot"><div id="track-meta" class="track-meta"></div><div id="track-time" class="track-time"></div></div>'
    },
    FM: { // online radio (#45, radio.js): its own view, apart from Spotify in W-02
      id: 'FM', pid: 'W-08', name: 'Online radio', source: 'Radio Browser',
      title: '<span id="fm-title" class="ptitle">RADIO</span>',
      tag: '<span class="pstate"><span>AUDIO</span><span id="fm-lamp">STANDBY</span></span><span class="ptag">FM</span>',
      body:
        '<div id="fm-name" class="track fm-name"></div>' +
        '<div id="fm-sub" class="fm-sub"><span></span><em id="fm-count"></em></div>' +
        '<div id="fm-dial" class="fm-dial"><div class="fm-fine"></div><div id="fm-marks"></div><div id="fm-needle" class="fm-needle"></div></div>' +
        '<div id="fm-acts" class="fm-acts"></div>' +
        '<div id="fm-lists" class="fm-lists"></div>' // full height (▲): the saved and the most played stations
    }
  };

  // Live views (#13): free APIs, no key. Each draws into its own canvas (live/*.js).
  function live(id, pid, name, source, title) {
    VIEWS[id] = {
      id: id, pid: pid, name: name, source: source, live: true,
      title: '<span class="ptitle">' + title + '</span>',
      tag: '<span class="ptag">' + id + '</span>',
      body: '<div class="lv"><div class="lv-main"></div><div class="lv-side"></div></div>' +
        '<div class="lv-msg"></div>' +
        '<div class="lv-foot"><span class="lv-src">SOURCE · ' + source.toUpperCase() + '</span><span class="lv-age"></span></div>'
    };
  }
  live('RAD', 'W-03', 'Rain radar', 'RainViewer', 'PRECIPITATION SCAN');
  live('AIR', 'W-04', 'Air quality and pollen', 'Open-Meteo air quality', 'AIR QUALITY');
  live('AUR', 'W-05', 'Aurora and space weather', 'NOAA space weather', 'AURORAL ACTIVITY');
  live('ORB', 'W-06', 'Orbital tracking', 'wheretheiss.at + CelesTrak', 'ORBITAL TRACKING · ISS');
  live('SEI', 'W-07', 'Seismic monitor', 'USGS', 'SEISMIC MONITOR');
  VIEWS.MET.pid = 'W-01'; VIEWS.TV.pid = 'W-02';

  var ROLLER = ['SEI', 'ORB', 'AUR', 'RAD', 'AIR', 'MET', 'TV', 'FM'], HOME = ROLLER.indexOf('MET');
  var LAYOUT = ['MET', 'TV'];

  function build() {
    var stage = document.getElementById('stage'), before = document.getElementById('status'), top = SLOTS[0];
    var box = document.createElement('div');
    box.className = 'roller';
    box.style.left = top.x - PAD + 'px'; box.style.top = top.y - PAD + 'px';
    box.style.width = top.w + 2 * PAD + 'px'; box.style.height = SLOTS[1].y + SLOTS[1].h - top.y + 2 * PAD + 'px';
    stage.insertBefore(box, before);
    ROLLER.forEach(function (id) {
      var v = VIEWS[id], at = LAYOUT.indexOf(id);
      var s = document.createElement('section');
      s.className = 'panel view-' + v.id.toLowerCase() + (v.live ? ' live' : '') + (at < 0 ? ' off-roll' : '');
      s.setAttribute('data-view', v.id);
      s.style.left = PAD + 'px'; s.style.top = PAD + 'px';
      s.style.width = top.w + 'px'; s.style.height = top.h + 'px';
      s.style.transform = 'translateY(' + Math.max(0, at) * STEP + 'px)';
      s.innerHTML =
        '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>' +
        '<div class="ph"><span class="pid">' + v.pid + '</span>' + v.title + '<span class="ruler"></span>' + v.tag + '</div>' +
        v.body;
      box.appendChild(s);
    });
  }

  return {
    sidebar: SIDEBAR, slots: SLOTS, step: STEP, pad: PAD, fullHeight: FULL_H, views: VIEWS, roller: ROLLER, home: HOME, layout: LAYOUT, build: build,
    // the panel showing a view, or null when it isn't on screen
    panel: function (id) { return document.querySelector('.panel[data-view="' + id + '"]'); }
  };
})();
layout.build();
