/* W-04 AIR · Air quality and pollen (#13 proof of concept). Data: Open-Meteo's air quality API (CAMS), no key.

   Left: the European Air Quality Index now, its band in words, and the next 24 hours as dot columns.
   Right: the pollutants behind it, each as a dot bar against the EAQI bands, and pollen in season
   (Europe only: alder, birch, grass, mugwort, ragweed); out of season or outside Europe it says DORMANT. */
'use strict';
(function () {
  var URL = 'https://air-quality-api.open-meteo.com/v1/air-quality?';
  var GASES = [ // id, label, the top of the EAQI bands (good, fair, moderate, poor, very poor), µg/m³
    ['pm2_5', 'PM2.5', [10, 20, 25, 50, 75]], ['pm10', 'PM10', [20, 40, 50, 100, 150]],
    ['nitrogen_dioxide', 'NO₂', [40, 90, 120, 230, 340]], ['ozone', 'O₃', [50, 100, 130, 240, 380]],
    ['sulphur_dioxide', 'SO₂', [100, 200, 350, 500, 750]]
  ];
  var POLLEN = [['alder_pollen', 'ALDER'], ['birch_pollen', 'BIRCH'], ['grass_pollen', 'GRASS'], ['mugwort_pollen', 'MUGWORT'], ['ragweed_pollen', 'RAGWEED']];
  var BANDS = ['GOOD', 'FAIR', 'MODERATE', 'POOR', 'VERY POOR', 'EXTREMELY POOR'];
  var v = { every: 30 * 60000, data: null };

  function band(aqi) { return BANDS[Math.min(5, Math.floor(aqi / 20))]; }
  function gasBand(x, edges) { for (var i = 0; i < edges.length; i++) if (x <= edges[i]) return i; return 5; }
  function pollenWord(x) { return x == null ? 'NO DATA' : x < 1 ? 'DORMANT' : x < 20 ? 'LOW' : x < 100 ? 'MODERATE' : 'HIGH'; }

  v.load = function (p) {
    var cur = GASES.map(function (g) { return g[0]; }).concat(POLLEN.map(function (x) { return x[0]; }), ['european_aqi']).join(',');
    return getJSON(URL + 'latitude=' + p.lat + '&longitude=' + p.lon + '&current=' + cur +
      '&hourly=european_aqi&forecast_hours=24&timezone=auto', 12000).then(function (d) {
      if (!d.current || d.current.european_aqi == null) throw new Error('no air data here');
      v.data = d;
    });
  };

  v.draw = function () {
    // half: the index and 24 h columns beside the lists; full (▲): the columns across the panel, the lists under them
    var d = v.data, c = live.colors(), a = live.area('AIR'), full = a.h > 600, w = full ? a.w : 470, h = full ? a.h - 260 : a.h;
    var main = live.part('AIR', 'lv-main');
    main.style.width = w + 'px'; main.style.height = h + 'px';
    var ctx = live.canvas('AIR', w, h);
    ctx.clearRect(0, 0, w, h);
    var aqi = Math.round(d.current.european_aqi), lvl = Math.min(5, Math.floor(aqi / 20));
    // the index, big, and its band
    ctx.font = '22px ' + c.font; ctx.fillStyle = c.label; ctx.fillText('EUROPEAN AQI', 0, 30);
    ctx.font = '96px ' + c.font; ctx.fillStyle = lvl >= 3 ? c.ink : c.lit;
    ctx.shadowColor = lvl >= 3 ? c.ink : c.lit; ctx.shadowBlur = 14;
    ctx.fillText(String(aqi), 0, 130);
    var nw = ctx.measureText(String(aqi)).width;
    ctx.shadowBlur = 0;
    ctx.font = '26px ' + c.font; ctx.fillStyle = lvl >= 3 ? c.ink : c.lit2;
    ctx.fillText(BANDS[lvl], nw + 24, 126);
    // the next 24 hours: a dot column an hour, 10 dots = 100
    var hrs = (d.hourly && d.hourly.european_aqi || []).slice(0, 24), cw = w / 24, top = 170, ch = h - top - 34, cell = ch / 10;
    ctx.font = '14px ' + c.font; ctx.fillStyle = c.label; ctx.fillText('NEXT 24 H', 0, top - 10);
    hrs.forEach(function (x, i) {
      var on = Math.max(1, Math.round(Math.min(100, x || 0) / 10));
      for (var k = 0; k < 10; k++) {
        var lit = k < on, bad = k >= 6;
        ctx.fillStyle = !lit ? live.rgba(c.inkRgb, 0.12) : bad ? c.ink : k >= 3 ? c.lit : live.rgba(c.litRgb, 0.6);
        ctx.fillRect(Math.round(i * cw + 2), Math.round(top + ch - (k + 1) * cell + 2), Math.round(cw - 5), Math.round(cell - 4));
      }
    });
    var t0 = d.hourly && d.hourly.time ? d.hourly.time : [];
    ctx.fillStyle = c.label;
    [0, 6, 12, 18].forEach(function (i) { if (t0[i]) ctx.fillText(t0[i].slice(11, 16), i * cw + 2, h - 8); });

    var rows = GASES.map(function (g) {
      var x = d.current[g[0]], b = x == null ? -1 : gasBand(x, g[2]);
      return '<div class="lv-row"><span class="k">' + g[1] + '</span><span class="v' + (b >= 3 ? ' alarm' : '') + '">' +
        live.bar(x == null ? 0 : Math.min(1, x / g[2][4]), 8, b >= 3 ? 'on' : 'lit') + ' ' +
        (x == null ? '—' : Math.round(x) + ' · ' + BANDS[b]) + '</span></div>';
    }).join('');
    var pol = POLLEN.map(function (x) {
      var n = d.current[x[0]];
      return '<div class="lv-row"><span class="k">' + x[1] + '</span><span class="v' + (n >= 100 ? ' alarm' : n >= 20 ? ' hot' : '') + '">' +
        pollenWord(n) + (n >= 1 ? ' · ' + Math.round(n) : '') + '</span></div>';
    }).join('');
    live.side('AIR', '<div class="lv-cols"><div><div class="lv-head">POLLUTANTS · UG/M³</div>' + rows + '</div>' +
      '<div><div class="lv-head">POLLEN · GRAINS/M³</div>' + pol + '</div></div>');
  };

  live.register('AIR', v);
})();
