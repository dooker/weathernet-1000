# Changelog

Versions follow [semantic versioning](https://semver.org): MAJOR.MINOR.PATCH.
The version lives in two places, kept equal: `version` in `weathernet-1000/config.xml` (the TV uses it)
and `bt-ver` in `weathernet-1000/index.html` (shown on the loader). `deploy.sh` stops if they differ.

The project is a **preview**: it works on the author's TV, but setting it up still takes developer tools
and a Spotify developer app of your own. See "Limits" in the README.

## 1.5.0 (preview), 2026-12-26

Music without a login: online radio in a view of its own, with the stations of Fallout and GTA. Two new themes, game
soundtracks through Spotify, touch, a calmer screen glitch, and a build for TVs from 2017.

- **Online radio** ([#45](https://github.com/dooker/weathernet-1000/issues/45)): music for anyone, no login and no limit
  on listeners. It is a view of its own, W-08 FM, one CH ▼ below Spotify; W-02 is unchanged. RADIO in the button row opens it.
  - **The dial:** ◀ ▶ tune. Your saved stations come first (★), then the 40 most played in the country.
  - **COUNTRY** picks whose stations are on the dial. It stays until you pick another, whatever the weather's place; the
    first time it is the weather place's country. Each country keeps its own saved stations and its last station.
    The frequently used countries (★) are at the top of its list, the most often picked first; Finland, Estonia,
    Fallout and GTA are there from the start.
  - **Fallout and GTA** are countries of their own: Diamond City Radio and 8 more from Fallout, K-JAH from three games,
    Channel X and 91 more from GTA III to VI. Fan-run streams by [Fallout.FM](http://fallout.fm/) and [GTARadio.net](https://gtaradio.net/).
  - **AUTO SEARCH** plays each station for 8 seconds and moves on, skipping silent ones, until OK keeps one.
  - **FIND STATION** searches by name, genre and country while you type. OK plays, ▶ saves (★), up to 8 for each country.
  - ▲ shows the dial with the saved and the most played stations below it. Settings › Radio changes the country, and plays or removes saved ones.
  - Radio and Spotify never sound at once on the TV: the one started last stops the other. After a restart the last
    station is on the dial, silent. A dropped stream comes back by itself.
  - On a tablet or phone: tap a station, swipe the dial.
  - Stations come from [Radio Browser](https://www.radio-browser.info/), a free open directory.
- **Soundtracks:** OST in the button row (once Spotify is linked), or Settings › Audio › Soundtracks, lists the official
  albums of The Witcher 3 and its two expansions, Diablo II, III and IV, and Diablo IV's two expansions. OK starts one on
  this TV, in W-02. It needs Spotify Premium, like all sound from W-02. The key hint beside the buttons gets shorter when six buttons leave it little room.
- **2017 TVs (Tizen 3.0):** `./deploy.sh --old-tv weathernet-1000` installs a copy for their old browser engine, which has no
  CSS variables, flex gaps or grid. `dev/oldtv.py` makes it from the app; all six themes and every view are in it.
- **UNITY, a fifth theme:** the public weather service of a spotless tomorrow. The first light theme: a white screen,
  clinical blue lines, deep navy readings, Exo 2 lettering, and a loader that speaks for the Ministry of Clear Skies.
  A steady picture whatever the flicker setting says: no scanlines, glow, flicker, glitch or channel static.
  Settings › Display says so on the flicker row. The phone's login page takes it too.
- **IMPERIUM, a sixth theme:** a sanctified cogitator of the Adeptus Meteorologica, in the Imperium's own colours:
  Imperial gold frames with crimson rivets, bone-white readings, red wax purity seals on the panels, the log on a green
  cogitator screen, the aquila over the loader and skulls on the grille. Cinzel capitals; titles in Space Marine,
  a fan-made 40K face with Ä, Ö and Å added. Its licence terms are unknown, so it stays out of git
  (`dev/space-marine-font.py` makes it) and titles fall back to Cinzel Decorative without it. The loader chants
  litanies and ends with THE EMPEROR PROTECTS. The phone's login page takes it too.
- **The screen glitch is shorter, rarer and has its own switch:** a burst is 3 or 4 quick frames (about a fifth of a
  second, was 0.7 s) every 2 to 5 minutes (was 25 to 70 s), and hits twice less often. A key press ends a burst at
  once, and none starts while keys are being pressed ([#39](https://github.com/dooker/weathernet-1000/issues/39)).
  Settings › Display › SCREEN GLITCH turns it on or off, kept per theme: on by default in SENTINEL, BBS and IMPERIUM,
  off in CLASSIC, BUNKER and UNITY. SCREEN FLICKER no longer switches the glitch.
- **A Spotify account that isn't on the roster says so** ([#38](https://github.com/dooker/weathernet-1000/issues/38)):
  W-02 shows ACCESS DENIED and what to do (the app's owner adds the account under User Management in the Spotify
  Developer Dashboard, at most 5). The login stays: no new glyph on every refusal. It checks again once a minute, and
  OK retries at once. The phone's login page says the same, with a link to the Dashboard.
- **Buttons you can read from the sofa** ([#40](https://github.com/dooker/weathernet-1000/issues/40)): the button row
  is bigger, in the main colour, each button outlined; the hint beside it is brighter.
- **Old-TV channel change** ([#41](https://github.com/dooker/weathernet-1000/issues/41)): a burst of static and the
  views' names on screen when Back rolls home or ▲ opens a full view. Plain CH presses stay instant. It follows SCREEN GLITCH.
- **The week's temperature as a line:** W-01 at full height runs the whole week's temperature, hour by hour, through
  the 7 day boxes, one scale for the week, with a dot on each day's warmest and coldest hour and NOW marked in today's
  box. It replaces the small range bars.
- **Touch** ([#14](https://github.com/dooker/weathernet-1000/issues/14)): on a tablet or phone, swipe ◀ ▶ on the 7-day
  card, swipe ▲ ▼ on the views to roll them, double-tap for the full view, tap the place name to set the position, tap
  keys and matches in the position panel, swipe down to close it or Settings. A portrait phone asks to be turned sideways.
- **Dev shell for the TV** ([#16](https://github.com/dooker/weathernet-1000/issues/16)): `./deploy.sh --dev-shell weathernet-1000`
  installs a page that opens the app from `python3 -I dev/server.py --lan` on the computer, so a save shows on the TV
  without a build. `./deploy.sh weathernet-1000` puts the normal app back.
- The channel roller and its seven views are no longer a proof of concept ([#13](https://github.com/dooker/weathernet-1000/issues/13), closes [#12](https://github.com/dooker/weathernet-1000/issues/12)).

## 1.4.0 (preview), 2026-12-12

More to watch: the channel key rolls through seven views, five of them live data from free sources, and any view
can fill the screen. Settings, themes and a button row arrive for the remote.

- **The channel key rolls through the views** ([#13](https://github.com/dooker/weathernet-1000/issues/13), proof of concept):
  CH ▲ ▼ (Page Up and Page Down on a keyboard) move one view per press, like a roller: SEI, ORB, AUR, RAD, AIR,
  MET and AUD in a loop. MET and AUD are home, and Back rolls home first. The views next to the screen load ahead,
  so they arrive drawn.
- **Five live views from free sources, no keys:**
  - **W-03 RAD:** the last 70 minutes of rain radar around the place (RainViewer), with range rings and the coast.
  - **W-04 AIR:** the European air quality index, the next 24 hours, pollutants and pollen (Open-Meteo).
  - **W-05 AUR:** the aurora oval, the Kp index for the past and next day, the solar wind, and a verdict for the place (NOAA).
  - **W-06 ORB:** where the ISS is, its track, and its next passes over the place from the app's own orbit model
    (wheretheiss.at and CelesTrak).
  - **W-07 SEI:** this week's earthquakes of magnitude 4.5 and up; the last day's pulse (USGS).

  A view loads only while it is on screen or next to it, and shows when it is waiting, failed (retrying in a minute)
  or out of date.
- **▲ fills the screen with the top view;** CH ▲ ▼ then flip views at full size, and ▲ or Back shrinks it again.
  At full size MET shows the week as seven columns, RAD the nearest rain in eight directions and the rain cover in each
  frame, and AUD the album cover as moving dots in the theme's colours, the track's details and what plays next.
- **The clock moved to the sidebar;** LINK, POS and SYNC moved into W-01, and AUDIO into W-02's header.
- **The Spotify login page wears the TV's theme:** the glyph's link carries it, and the phone page shows its colours
  and lettering.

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
