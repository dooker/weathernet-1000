/* W-07 SEI · Seismic monitor (#13 proof of concept). Data: the USGS earthquake feed (earthquake.usgs.gov), no key.

   A world map of dots from 80N to 60S, every earthquake of magnitude 4.5 and up in the past week as a ring sized
   by its magnitude, the last day's lit and pulsing, older ones dimmer. In a slot of the roller (half height): the
   map on the left; counts, the strongest, the nearest to the place and the five latest on the right. At full
   height (.full, for a full-screen view, not decided yet): the map across the panel, under it the ten latest.
   A tsunami message from USGS is shown on the quake's line. The pulse redraws only a small overlay canvas. */
'use strict';
(function () {
  var URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson';
  var TOP = 80, BOTTOM = -60;
  var v = { every: 5 * 60000, quakes: [], map: null, anim: 0, w: 0, h: 0 };

  v.load = function () {
    return getJSON(URL, 15000).then(function (d) {
      v.quakes = (d.features || []).filter(function (f) { return f.properties.type === 'earthquake' && f.properties.mag != null; })
        .map(function (f) {
          var g = f.geometry.coordinates, q = f.properties;
          return { lat: g[1], lon: g[0], depth: g[2], mag: q.mag, place: q.place || '', t: q.time, tsunami: q.tsunami === 1, alert: q.alert };
        }).sort(function (a, b) { return b.t - a.t; });
    });
  };

  function radius(m) { return 3 + Math.max(0, m - 4.5) * 5; }
  v.draw = function () {
    var c = live.colors(), a = live.area('SEI'), full = a.h > 600, sun = live.subSolar(), now = Date.now();
    var w = full ? a.w : Math.round(a.h * 360 / (TOP - BOTTOM)), h = Math.round(w * (TOP - BOTTOM) / 360);
    v.full = full;
    live.panel('SEI').classList.toggle('full', full);
    v.w = w; v.h = h;
    var main = live.part('SEI', 'lv-main');
    main.style.width = w + 'px'; main.style.height = h + 'px';
    var ctx = live.canvas('SEI', w, h);
    ctx.clearRect(0, 0, w, h);
    v.map = live.worldDots(ctx, 0, 0, w, h, 7, function (lat, lon, land) {
      return land ? (live.isNight(lat, lon, sun) ? live.rgba(c.inkRgb, 0.3) : live.rgba(c.inkRgb, 0.55)) : live.rgba(c.inkRgb, 0.06);
    }, TOP, BOTTOM);
    // the place
    var at = v.map(state.place.lat, state.place.lon);
    ctx.strokeStyle = c.lit2; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(at[0] - 12, at[1]); ctx.lineTo(at[0] + 12, at[1]); ctx.moveTo(at[0], at[1] - 12); ctx.lineTo(at[0], at[1] + 12); ctx.stroke();
    // older quakes first, so the newest sit on top
    v.quakes.slice().reverse().forEach(function (q) {
      var pt = v.map(q.lat, q.lon), age = (now - q.t) / 3600000, r = radius(q.mag);
      ctx.strokeStyle = age < 24 ? c.hot : age < 72 ? c.lit : live.rgba(c.litRgb, 0.45);
      ctx.fillStyle = age < 24 ? live.rgba(c.hotRgb, 0.35) : live.rgba(c.litRgb, age < 72 ? 0.2 : 0.08);
      ctx.lineWidth = age < 24 ? 2 : 1.5;
      ctx.beginPath(); ctx.arc(pt[0], pt[1], r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (q.mag >= 6) { ctx.font = '15px ' + c.font; ctx.fillStyle = c.hot; ctx.fillText('M' + q.mag.toFixed(1), pt[0] + r + 4, pt[1] + 5); }
    });
    sideInfo();
  };

  // The last day's quakes send out a ring every 2 s.
  function pulse() {
    if (!v.map) return;
    var c = live.colors(), ctx = live.canvas('SEI', v.w, v.h, 'lv-over'), now = Date.now(), ph = (now % 2000) / 2000;
    ctx.clearRect(0, 0, v.w, v.h);
    ctx.strokeStyle = c.hot; ctx.lineWidth = 2;
    v.quakes.forEach(function (q) {
      if (now - q.t > 86400000) return;
      var pt = v.map(q.lat, q.lon), r = radius(q.mag);
      ctx.globalAlpha = 1 - ph;
      ctx.beginPath(); ctx.arc(pt[0], pt[1], r + ph * 26, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }
  v.start = function () { clearInterval(v.anim); v.anim = setInterval(pulse, 100); };
  v.stop = function () { clearInterval(v.anim); };

  function ago(t) {
    var m = Math.round((Date.now() - t) / 60000);
    return m < 60 ? m + ' MIN AGO' : m < 2880 ? Math.round(m / 60) + ' H AGO' : Math.round(m / 1440) + ' DAYS AGO';
  }
  function where(s) { return live.esc(s.toUpperCase()); }
  function sideInfo() {
    var p = state.place, now = Date.now(), qs = v.quakes;
    if (!qs.length) { live.side('SEI', '<div class="lv-say">NO EVENTS OVER M4.5 THIS WEEK</div>'); return; }
    var day = qs.filter(function (q) { return now - q.t < 86400000; }).length;
    var top = qs.reduce(function (b, q) { return q.mag > b.mag ? q : b; }, qs[0]);
    var near = qs.reduce(function (b, q) { var d = live.km(p.lat, p.lon, q.lat, q.lon); return !b || d < b.d ? { q: q, d: d } : b; }, null);
    function line(q) {
      return '<div' + (now - q.t < 86400000 ? ' class="new"' : '') + '><b>' + live.dayClock(q.t) + '  M' + q.mag.toFixed(1) + '</b><span>' +
        where(q.place) + ' · ' + Math.round(q.depth) + ' KM DEEP' + (q.tsunami ? ' · TSUNAMI MESSAGE' : '') + '</span></div>';
    }
    var latest = qs.slice(0, 10);
    if (!v.full) {
      live.side('SEI',
        '<div class="lv-row"><span class="k">24 H</span><span class="v hot">' + day + ' · WEEK ' + qs.length + '</span></div>' +
        '<div class="lv-row"><span class="k">TOP</span><span class="v' + (top.mag >= 6.5 ? ' alarm' : ' hot') + '">M' + top.mag.toFixed(1) + ' · ' + ago(top.t) + '</span></div>' +
        '<div class="lv-row"><span class="k">NEAREST</span><span class="v">' + live.num(near.d) + ' KM ' +
          compass(live.bearing(p.lat, p.lon, near.q.lat, near.q.lon)) + '</span></div>' +
        '<div class="lv-head">LATEST</div>' +
        '<div class="lv-list">' + latest.slice(0, 5).map(line).join('') + '</div>');
      return;
    }
    live.side('SEI',
      '<div class="lv-cols">' +
        '<div><div class="lv-row"><span class="k">LAST 24 H</span><span class="v hot">' + day + ' EVENTS · ' + qs.length + ' THIS WEEK</span></div>' +
        '<div class="lv-row"><span class="k">STRONGEST</span><span class="v' + (top.mag >= 6.5 ? ' alarm' : ' hot') + '">M' + top.mag.toFixed(1) + ' · ' + ago(top.t) + ' · ' + where(top.place) + '</span></div></div>' +
        '<div><div class="lv-row"><span class="k">NEAREST</span><span class="v">' + live.num(near.d) + ' KM ' +
          compass(live.bearing(p.lat, p.lon, near.q.lat, near.q.lon)) + ' · M' + near.q.mag.toFixed(1) + ' · ' + ago(near.q.t) + '</span></div>' +
        '<div class="lv-row"><span class="k">PLACE</span><span class="v">' + where(near.q.place) + '</span></div></div>' +
      '</div>' +
      '<div class="lv-head">LATEST</div>' +
      '<div class="lv-cols"><div class="lv-list">' + latest.slice(0, 5).map(line).join('') + '</div>' +
        '<div class="lv-list">' + latest.slice(5, 10).map(line).join('') + '</div></div>');
  }

  live.register('SEI', v);
})();
