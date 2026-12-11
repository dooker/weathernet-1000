# Changelog

Versions follow [semantic versioning](https://semver.org): MAJOR.MINOR.PATCH.
The version lives in two places, kept equal: `version` in `weathernet-1000/config.xml` (the TV uses it)
and `bt-ver` in `weathernet-1000/index.html` (shown on the loader). `deploy.sh` stops if they differ.

The project is a **preview**: it works on the author's TV, but setting it up still takes developer tools
and a Spotify developer app of your own. See "Limits" in the README.

## Next version, not released yet

- **W-02 is titled with the linked Spotify account,** the way W-01 shows the place: `W-02 DOOKER ··· AUD`.
  The tag is always `AUD`, like `MET`; the playback state stays in the sidebar's AUDIO row. Without a login
  the title says `NO UPLINK`. A long place or account name ends in `…`.
- **W-02 track info as label rows** ([#32](https://github.com/dooker/weathernet-1000/issues/32)): `SOURCE`, `OPERATOR` and
  `ARCHIVE` under the title instead of one long line; a row with no value is left out. The wave takes the right half
  and fades in from the left. Idle, error and the glyph screen keep their one-line message.
- **The ruler in W-02's header shows the playing device's volume** ([#32](https://github.com/dooker/weathernet-1000/issues/32)),
  with the number by the tag (`72% AUD`). A device that can't report it shows the plain ruler.
- **The artist and the place type in** ([#15](https://github.com/dooker/weathernet-1000/issues/15)), letter by letter, like the song title.
- **The badge sits above the sidebar** ([#31](https://github.com/dooker/weathernet-1000/issues/31)), full width; the
  bordered box starts below it with the 7-day outlook.
- **The loader shows the version after the title** ([#29](https://github.com/dooker/weathernet-1000/issues/29)): `WEATHERNET 1000 [V1.3.0]`.
- **A shorter switch-off** ([#33](https://github.com/dooker/weathernet-1000/issues/33)): the CRT closing animation takes 1 second instead of 2.
- **Animated weather icons** ([#18](https://github.com/dooker/weathernet-1000/issues/18)): the dot-matrix icons in W-01 and
  the 7-day card swap between two frames, like a 90s LCD: the rain falls, the sun's rays pulse, the storm flashes twice.
  Still when the viewer asks for less motion.
- **The position search suggests districts and streets while typing:** `VANTAANPOR` already finds Vantaanportti
  (Photon, an OpenStreetMap search made for search-as-you-type). Addresses show once a number is typed; the Search key
  still asks Nominatim for exact addresses.
- **The position panel has a ◀ Back key** in its bottom row.
- **The glyph screen fits W-02:** steps 1-2-3 sit beside the glyph, one line each, under the title.
- **A button row replaces the legend** ([#17](https://github.com/dooker/weathernet-1000/issues/17)): REFRESH, PLAY ON
  TERMINAL (PAUSE while it plays here; SKIP or WAKE AUDIO without a login), SETTINGS, EXIT. ▼ enters it, ◀ ▶ pick,
  OK presses. PLAY ON TERMINAL works from the Samsung Smart Remote too ([#7](https://github.com/dooker/weathernet-1000/issues/7)).
  ▲ no longer opens the position panel, and ▼ no longer skips the glyph: both are buttons or Settings now.
- **Settings** ([#11](https://github.com/dooker/weathernet-1000/issues/11)): POSITION, PLACES, AUDIO and DISPLAY, page by
  page; Back goes one page back and keeps your row.
  - **PLACES** ([#6](https://github.com/dooker/weathernet-1000/issues/6)): use a saved place again or remove it (asks
    first). The place in use can't be removed.
  - **AUDIO:** the linked account, SWITCH ACCOUNT and UNLINK (both ask first), or LINK ACCOUNT and GLYPH ON SCREEN.
  - **DISPLAY › SCREEN FLICKER** ([#10](https://github.com/dooker/weathernet-1000/issues/10)): like an old tube, a soft
    dark band rolls down the screen, and every 8 to 25 s the picture stutters for a moment. Every 25 to 70 s the
    whole screen glitches for under a second: slices shift sideways and split into the theme's two colours (the
    ESC logo's glitch). On by default; off makes it steady.
  - **DISPLAY › THEME** ([#25](https://github.com/dooker/weathernet-1000/issues/25)): four looks for the whole app, the
    loader included, kept on the TV and there from the first frame:
    - **CLASSIC:** today's look, the default.
    - **SENTINEL:** red frames, yellow readings, hard glow, targeting frames; a machine voice in the loader.
    - **BUNKER:** green phosphor, rounded screens, heavier scanlines; a cheerful shelter voice.
    - **BBS:** yellow DOS lettering, double-line boxes, `C:\>` in the log; a modem voice (`CONNECT 2400`).

## 1.3.0 (preview), 2026-12-11

Spotify for any household: the login moves from a file in the app package to a QR code on the TV.

- **Spotify login on the TV with a QR code** (#8): any household links its own account from a phone; nothing
  personal is built into the code any more. Whoever installs the app makes a free Spotify developer app
  (Spotify allows 5 accounts per app) and sets its Client ID as `SPOTIFY_CLIENT_ID` in `tv-env.local.sh`;
  the QR code carries it, so people scanning only log in. ▼ skips the prompt. A login Spotify stops accepting
  brings the QR code back.
  `spotify_auth.py` is gone. TVs on 1.2.0 ask for one scan after updating.
- **Spotify texts in the console's voice:** the link panel, the log and the phone page talk like the
  terminal ("UPLINK SPOTIFY", "SCAN THE GLYPH WITH YOUR HANDHELD"). The steps for making the Spotify app
  are in the README.

## 1.2.0 (preview), 2026-12-11

Small fixes after the first public version ([milestone 1.2.0](https://github.com/dooker/weathernet-1000/milestone/1)).

- **Spotify on the TV comes back after a dropped connection** (#21): if the TV was playing when its Spotify
  player lost the connection, playback moves back to the TV when it reconnects. Before, nothing took it back.
- **OK starts the sound when the TV blocks it** (#22): W-02 says `PRESS OK FOR SOUND`, or
  `CONNECTION LOST · RECONNECTING`, instead of only `PAUSED`.
- **Weather retries sooner** (#20): after a failed sync, after 1, 2, 5, then every 15 minutes, and the sidebar
  says `FAILED · RETRY 2 MIN` (or `OFFLINE`). A sync that hangs no longer blocks later ones.
- **◀ ▶ move only the 7-day card** (#4); W-01 always shows today. Back, or 30 s without a key, lets the card
  rotate again.
- **"Locating..."** (#3) shows for 1 to 2 s after picking a place, with dots that build up.
- **One size for every song title** (#2); a long title ends in `…`.
- **Place names stay inside the position popup** (#1); the coordinates always show.
- **The app version shows in the sidebar** (#24), dimmed, over the dots at the bottom.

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
