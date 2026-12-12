/* W-05 AUR · Aurora and space weather (#13 proof of concept). Data: NOAA SWPC (services.swpc.noaa.gov), no key;
   the sky's cloud cover from Open-Meteo.

   Left: the northern hemisphere seen from above the pole, the place at the bottom looking north, land as dots
   and NOAA's OVATION aurora forecast (the chance of aurora overhead, the next 30 to 90 minutes) lit over it.
   Middle: Kp, the planetary geomagnetic index, for the past 24 hours and NOAA's forecast for the next 24, one
   dot column every 3 hours; 5 and up is a storm. Right: the verdict for the place, and the numbers behind it:
   the chance overhead and on the northern horizon (the most within 8 degrees north), the solar wind's speed
   and Bz (south, negative, lets the wind in), whether the sky is dark, and the clouds in the way.
   OVATION's file is about 900 kB, so the view reloads every 15 minutes, and only while it is on screen. */
'use strict';
(function () {
  var SWPC = 'https://services.swpc.noaa.gov/';
  var v = { every: 15 * 60000, ov: null, kp: [], kpf: [], wind: null, mag: null, cloud: null };

  function ovAt(lat, lon) { // the chance at a point, from the 1-degree grid (index: lon * 181 + lat + 90)
    if (!v.ov) return 0;
    var lo = ((Math.round(lon) % 360) + 360) % 360, la = Math.max(-90, Math.min(90, Math.round(lat)));
    return v.ov[lo * 181 + la + 90] || 0;
  }

  v.load = function (p) {
    return Promise.all([
      getJSON(SWPC + 'json/ovation_aurora_latest.json', 20000),
      getJSON(SWPC + 'products/noaa-planetary-k-index-forecast.json', 10000),
      getJSON(SWPC + 'products/summary/solar-wind-speed.json', 10000).catch(function () { return null; }),
      getJSON(SWPC + 'products/summary/solar-wind-mag-field.json', 10000).catch(function () { return null; }),
      getJSON('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon + '&current=cloud_cover&timezone=auto', 10000)
        .catch(function () { return null; })
    ]).then(function (r) {
      var grid = new Uint8Array(360 * 181);
      (r[0].coordinates || []).forEach(function (c) { grid[c[0] * 181 + c[1] + 90] = c[2]; });
      v.ov = grid; v.ovTime = r[0]['Forecast Time'];
      v.kpAll = (r[1] || []).map(function (x) { return { t: Date.parse(x.time_tag + 'Z'), kp: x.kp, obs: x.observed }; });
      v.wind = r[2] && r[2][0]; v.mag = r[3] && r[3][0];
      v.cloud = r[4] && r[4].current ? r[4].current.cloud_cover : null;
    });
  };

  var sunAlt = live.sunAlt;
  function nextDark(p) { // now, or when the sun next goes 6 degrees under (civil dusk), within a day
    if (sunAlt(p.lat, p.lon) < -6) return 0;
    for (var t = Date.now(); t < Date.now() + 86400000; t += 5 * 60000) if (sunAlt(p.lat, p.lon, t) < -6) return t;
    return -1; // midnight sun
  }

  v.draw = function () {
    // half: map, Kp and the numbers side by side; full (▲): map and Kp bigger, the numbers under them
    var p = state.place, c = live.colors(), a = live.area('AUR'), full = a.h > 600, h = full ? a.h - 210 : a.h, R = h / 2 - 4, w = h + 40 + 420;
    var main = live.part('AUR', 'lv-main');
    main.style.width = w + 'px'; main.style.height = h + 'px';
    var ctx = live.canvas('AUR', w, h);
    ctx.clearRect(0, 0, w, h);
    // the polar map: colatitude 0 to 50 degrees (90N to 40N) fills the circle
    var cx = h / 2, cy = h / 2, STEP = 7, sun = live.subSolar();
    for (var y = STEP / 2; y < h; y += STEP) {
      for (var x = STEP / 2; x < h; x += STEP) {
        var dx = x - cx, dy = y - cy, r = Math.sqrt(dx * dx + dy * dy);
        if (r > R) continue;
        var lat = 90 - r / R * 50, lon = p.lon + Math.atan2(dx, dy) / live.RAD;
        var au = ovAt(lat, lon), land = live.landAt(lat, lon), night = live.isNight(lat, lon, sun);
        var col = au >= 50 ? c.hot : au >= 25 ? c.lit : au >= 8 ? live.rgba(c.litRgb, 0.6) : au >= 2 ? live.rgba(c.litRgb, 0.32) :
          land ? (night ? live.rgba(c.inkRgb, 0.75) : live.rgba(c.inkRgb, 0.45)) : live.rgba(c.inkRgb, 0.08);
        ctx.fillStyle = col;
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
    }
    ctx.strokeStyle = live.rgba(c.inkRgb, 0.5); ctx.setLineDash([2, 5]); ctx.lineWidth = 1;
    [60, 50].forEach(function (lat) { ctx.beginPath(); ctx.arc(cx, cy, (90 - lat) / 50 * R, 0, Math.PI * 2); ctx.stroke(); });
    ctx.setLineDash([]);
    var pr = (90 - p.lat) / 50 * R; // the place: straight below the pole
    if (pr <= R) {
      ctx.strokeStyle = c.hot; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy + pr, 7, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.font = '13px ' + c.font; ctx.fillStyle = c.label;
    ctx.fillText('N POLE', cx - 26, cy - 8);
    ctx.fillText('60°', cx + 4, cy - (30 / 50) * R - 4);

    // Kp: 8 columns back, 8 forward, 9 dots high
    var kx = h + 40, kw = 420, top = 30, kh = h - top - 40, now = Date.now();
    var past = v.kpAll.filter(function (k) { return k.t <= now && k.t > now - 86400000; }).slice(-8);
    var next = v.kpAll.filter(function (k) { return k.t > now; }).slice(0, 8);
    var cols = past.concat(next), cw = kw / 16, cell = kh / 9;
    ctx.font = '14px ' + c.font; ctx.fillStyle = c.label;
    ctx.fillText('KP · PAST 24 H', kx, 16); ctx.fillText('NEXT 24 H', kx + kw / 2 + 6, 16);
    cols.forEach(function (k, i) {
      var on = Math.round(k.kp), fut = i >= past.length;
      for (var j = 0; j < 9; j++) {
        var lit = j < on;
        ctx.fillStyle = !lit ? live.rgba(c.inkRgb, 0.1) : j >= 4 ? c.ink : fut ? live.rgba(c.litRgb, 0.45) : c.lit;
        ctx.fillRect(Math.round(kx + i * cw + 2), Math.round(top + kh - (j + 1) * cell + 2), Math.round(cw - 5), Math.round(cell - 4));
      }
    });
    ctx.strokeStyle = c.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(kx + past.length * cw, top - 4); ctx.lineTo(kx + past.length * cw, top + kh + 4); ctx.stroke();
    ctx.fillStyle = c.label;
    ctx.fillText('NOW', kx + past.length * cw - 18, h - 14);
    ctx.textAlign = 'right'; ctx.fillText('5 = STORM', kx + kw - 4, top + kh - 4 * cell - 6); ctx.textAlign = 'left';

    // the verdict
    var here = ovAt(p.lat, p.lon), north = 0;
    for (var d = 0; d <= 8; d++) for (var e = -6; e <= 6; e += 2) north = Math.max(north, ovAt(p.lat + d, p.lon + e));
    var dark = nextDark(p), best = Math.max(here, north);
    var kpNow = past.length ? past[past.length - 1].kp : null;
    var say = best < 5 ? 'AURORA UNLIKELY' : best < 15 ? 'FAINT CHANCE · NORTHERN HORIZON' : best < 40 ? 'POSSIBLE · LOOK NORTH' : 'LIKELY · LOOK UP';
    var sky = dark === 0 ? 'DARK NOW' : dark < 0 ? 'NO DARKNESS TODAY' : 'DARK FROM ' + live.clock(dark);
    var bz = v.mag ? v.mag.bz_gsm : null;
    var rows = [
      '<div class="lv-row"><span class="k">OVERHEAD</span><span class="v' + (here >= 15 ? ' hot' : '') + '">' + here + ' %</span></div>',
      '<div class="lv-row"><span class="k">HORIZON N</span><span class="v' + (north >= 15 ? ' hot' : '') + '">' + north + ' %</span></div>',
      '<div class="lv-row"><span class="k">KP NOW</span><span class="v' + (kpNow >= 5 ? ' alarm' : '') + '">' + (kpNow == null ? '—' : kpNow.toFixed(1)) +
        (kpNow >= 5 ? ' · GEOMAGNETIC STORM' : '') + '</span></div>',
      '<div class="lv-row"><span class="k">SOLAR WIND</span><span class="v">' + (v.wind ? v.wind.proton_speed + ' KM/S' : '—') + '</span></div>',
      '<div class="lv-row"><span class="k">BZ</span><span class="v' + (bz < -5 ? ' hot' : '') + '">' + (bz == null ? '—' : (bz > 0 ? '+' : '') + bz + ' NT · ' + (bz < 0 ? 'OPEN' : 'CLOSED')) + '</span></div>',
      '<div class="lv-row"><span class="k">SKY</span><span class="v">' + sky + '</span></div>',
      '<div class="lv-row"><span class="k">CLOUDS</span><span class="v' + (v.cloud >= 80 ? ' alarm' : '') + '">' + (v.cloud == null ? '—' : v.cloud + ' %' + (v.cloud >= 80 ? ' · BLOCKED' : '')) + '</span></div>'];
    var head = '<div class="lv-say">' + say + '</div>';
    live.side('AUR', full ? head + '<div class="lv-cols"><div>' + rows.slice(0, 4).join('') + '</div><div>' + rows.slice(4).join('') + '</div></div>'
      : head + rows.join(''));
  };

  live.register('AUR', v);
})();
