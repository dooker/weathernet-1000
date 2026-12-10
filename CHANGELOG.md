# Changelog

Versions follow [semantic versioning](https://semver.org): MAJOR.MINOR.PATCH.
The version lives in two places, kept equal: `version` in `weathernet-1000/config.xml` (the TV uses it)
and `bt-ver` in `weathernet-1000/index.html` (shown on the loader). `deploy.sh` stops if they differ.

The project is a **preview**: it works on the author's TV, but setting it up still takes developer tools
and a Spotify developer app of your own. See "Limits" in the README.

## 1.1.0 (preview), 2026-12-10

First public version.

- **Loader:** a boot sequence with a live globe. Twelve weather satellites answer one by one, then the
  forecast models behind Open-Meteo report their latest run (ECMWF, NOAA GFS, Météo-France, DMI, MET Norway).
- **Weather:** today's conditions, a 24-hour trace and a 7-day outlook from Open-Meteo.
- **Position:** estimated from the internet address on first start. ▲ opens a popup with the app's own
  on-screen keyboard; it searches towns while you type and streets (OpenStreetMap) on Search.
  Saved places appear first.
- **Music:** what Spotify plays on your account. The TV is a Spotify Connect speaker, "WeatherNet 1000",
  and takes the sound when the app starts. A new song title is typed in letter by letter.
- **Back:** goes to today, then closes the app with a CRT switch-off (the picture collapses to a line,
  then a dot).
- **Local development:** a dev server with live reload and a small app window (`dev/window.sh`).

## 1.0.x (not published)

Earlier builds on the author's TV only.
