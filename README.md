# WeatherNet 1000

A retro-terminal weather and music console for Samsung smart TVs (Tizen). Red phosphor, scanlines,
a boot sequence, and a CRT switch-off when you leave.

> **Status: preview, version 1.2.0.** It runs every day on the author's TV, but it is not ready for
> everyone yet. Installing it takes Samsung's developer tools and Developer Mode on the TV, and music
> needs a Spotify developer app of your own. See [Limits](#limits), the [issues](https://github.com/dooker/weathernet-1000/issues) and the [roadmap](ROADMAP.md).

![The console: today's weather, a 24-hour trace, the 7-day outlook and what Spotify is playing](docs/screenshots/console-1.2.0.jpg)

| Start-up | Choosing the position |
| --- | --- |
| ![The loader: weather satellites answering one by one around a globe](docs/screenshots/loader-1.2.0.jpg) | ![The position popup with its own on-screen keyboard and matching places](docs/screenshots/position-1.2.0.jpg) |

## What it does

- **Weather:** the forecast for where the TV is, from [Open-Meteo](https://open-meteo.com) (no key needed):
  now, a 24-hour trace and a 7-day outlook.
- **Position:** estimated from the TV's internet address on the first start. In Settings › Position you pick a
  town, district or street with the remote, on the app's own keyboard. Towns, districts and streets appear
  while you type; Search also finds exact addresses ([OpenStreetMap](https://www.openstreetmap.org/copyright)).
- **Buttons and Settings:** ▼ moves into the button row at the bottom (REFRESH, PLAY ON TERMINAL, OST, RADIO, SETTINGS, EXIT),
  ◀ ▶ pick, OK presses. Settings holds the position, saved places, the Spotify login, the theme (CLASSIC,
  SENTINEL, BUNKER, BBS, UNITY, IMPERIUM), the screen flicker and the screen glitch.
- **Music:** what Spotify is playing on your account. The TV also shows up in Spotify as a speaker,
  "WeatherNet 1000", and takes the sound when the app starts (Spotify Premium needed for sound).
- **Soundtracks:** OST in the button row starts an official Witcher 3 or Diablo album on the TV, through Spotify.
- **Radio:** online stations with no login, on a dial of their own (W-08 FM): any country's stations, saved ones, search and auto search.
  Fallout and GTA are countries too. ▼, then RADIO, opens the dial: ◀ ▶ tune, OK plays, ▼ again reaches its buttons
  (AUTO SEARCH, FIND STATION, SAVE ★, COUNTRY), Back leaves.
- **Start-up:** a boot sequence where weather satellites answer one by one and the real forecast models
  behind Open-Meteo report their latest run.
- **Back:** lets the 7-day card rotate again if you stepped it with ◀ ▶; otherwise it closes the app with a CRT switch-off.

## What you need

- A Samsung TV with Tizen 6 or newer and
  [Developer Mode](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html) switched on.
- [Tizen Studio](https://developer.tizen.org/development/tizen-studio/download) with the TV extensions, and a
  Samsung TV certificate profile (Certificate Manager, needs a Samsung account) that lists your TV.
- Python 3 on the computer you deploy from. The scripts are written for macOS; Linux should work.
- For music: a phone, a Spotify account, and a free Spotify developer app of your own
  ([Spotify app](#spotify-app-once-per-home) below). Sound on the TV needs Spotify Premium.

## Set up

About 1 hour the first time, most of it in Tizen Studio.

1. **Developer Mode on the TV:** open Apps, type `12345` on the remote, switch Developer Mode on and enter
   your computer's IP address. Restart the TV.
2. **Certificate:** in Tizen Studio's Certificate Manager, create a Samsung TV certificate profile and add
   your TV's DUID to it.
3. **Tell the scripts where your TV is:** copy `tv-env.example.sh` to `tv-env.local.sh` and fill in
   `TV_IP` and `PROFILE` (the certificate profile's name). For music, also `SPOTIFY_CLIENT_ID`, the Client ID
   of your [Spotify app](#spotify-app-once-per-home). The local file is not committed; `deploy.sh` builds the
   Client ID into the app (it is not a secret).
4. **Start the relay to the TV** in a terminal of its own (macOS may block the Tizen tools from the local
   network otherwise): `python3 -I sdbrelay.py <TV_IP>`
5. **Build, sign, install and start:** `./deploy.sh weathernet-1000`. The app then sits in the TV's app list
   as "WeatherNet 1000".
6. **Link Spotify on the TV (optional):** the music panel shows a glyph (a QR code). Scan it with your phone
   and log in to Spotify; nobody types a Client ID. Everyone's Spotify account must be listed under User
   Management in your Spotify app. The login stays on the TV only. SKIP AUDIO in the button row skips it; the weather works without music.
   Without `SPOTIFY_CLIENT_ID` the panel says `NO CLIENT ID`.

### Spotify app (once per home)

About 3 minutes. Spotify lets one developer app link only 5 accounts, so each home makes its own. It's free.

1. Open [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) and log in.
2. **Create app.** Name and description: anything, for example "WeatherNet 1000".
3. **Redirect URI**, exactly: `https://dooker.github.io/weathernet-1000/login.html`
4. Tick **Web API** and **Web Playback SDK**, accept the terms, **Save**.
5. Copy the app's **Client ID** into `tv-env.local.sh` as `SPOTIFY_CLIENT_ID=…`.
6. Others in your home: add their Spotify e-mail under **User Management** (up to 5 people).

## Develop locally

Every change can be seen on the computer first, without the TV.

- `dev/window.sh` opens the app in a small window of its own (960×540) and starts the dev server
  (`dev/server.py`, http://localhost:8770), which reloads the page on every save.
- Keyboard: arrows and Enter act as the remote, Esc is Back, Space is Play.
- Add to the address (or give as an argument to `dev/window.sh`): `reset` (forget saved data, like a first start),
  `noip` (the position estimate fails), `demo` (made-up songs, no Spotify needed),
  `sound` (the local copy takes the Spotify sound like the TV does).
- `./debug.sh weathernet-1000` starts the app on the TV with DevTools on localhost:9222;
  `python3 -I cdp_eval.py "<js>"` runs JavaScript in it.
- Changes on the TV without a build: `./deploy.sh --dev-shell weathernet-1000` once, then run
  `python3 -I dev/server.py --lan`. The TV opens the app from the computer, and every save reloads it there too, as in the local window.
  `./deploy.sh weathernet-1000` puts the normal app back.
- **A TV from 2017 (Tizen 3.0):** `./deploy.sh --old-tv weathernet-1000` installs a copy that `dev/oldtv.py` makes for its
  old browser engine. Start the relay with that TV's address, and list its DUID in the certificate. The app's own files stay as they are.
- Touch: in a browser on a tablet or phone, swipes and taps do what the remote does (sideways only).

### With Claude Code

`.claude/` holds two project skills, `deploy` and `add-issue`, and the dev-server config for [Claude Code](https://claude.com/claude-code).
With them, Claude runs and checks every change in the local window first, deploys to the TV only when you ask,
and puts every new issue into the roadmap's build order.

## Limits

What doesn't work yet, or works only for the author's setup:

- **Each household needs its own Spotify developer app.** Spotify lets an app in development mode link only
  5 accounts, and lifts that only for companies, so one shared app can't serve everyone
  ([steps](#spotify-app-once-per-home)). The login travels from the phone to the TV through [ntfy.sh](https://ntfy.sh),
  a free relay; what passes there is a one-time code that is useless without a secret that stays on the TV.
  Several accounts and removing one come with Settings ([#9](https://github.com/dooker/weathernet-1000/issues/9), [#11](https://github.com/dooker/weathernet-1000/issues/11)).
- **Developer install only.** The app isn't in Samsung's app store. It is signed with your own certificate,
  so it installs only on TVs that certificate lists.
- **Tested on two TVs:** a 1920×1080 Samsung TV with Tizen 6+ and the Samsung Smart Remote, and a 2017 one with
  Tizen 3.0 (`--old-tv`; Spotify's sound is not tested there). Other models may differ. The Smart Remote has no Play key, so "Play on terminal" can't be reached from it yet ([#7](https://github.com/dooker/weathernet-1000/issues/7)).
- **Weather:** English texts and metric units. The position estimate from the internet address can be a town off.
  Street search allows one request a second (OpenStreetMap's rule).
- **One screen of views:** weather and music only. More views, and the channel key to switch them, are planned
  ([#12](https://github.com/dooker/weathernet-1000/issues/12), [#13](https://github.com/dooker/weathernet-1000/issues/13)).

## Versions

The app follows [semantic versioning](https://semver.org). Changes are listed in [CHANGELOG.md](CHANGELOG.md),
and each release is a git tag (`v1.5.0`). The loader shows the version at the bottom left, and the console
at the bottom of the sidebar.

## Files

| Path | What it is |
| --- | --- |
| `weathernet-1000/` | The TV app: `index.html`, `app.js` (weather, music, remote), `boot.js` (start-up sequence), `places.js` (position and its popup), `radio.js` (online radio), `stations.js` (its search), `layout.js` (which view goes where), `style.css`, `config.xml` |
| `deploy.sh`, `debug.sh`, `tv-env.sh` | Build and install on the TV, debug mode, shared settings |
| `sdbrelay.py` | Forwards a local port to the TV's developer port |
| `docs/login.html` | The phone page of the Spotify link, on GitHub Pages |
| `dev/` | Local dev server, small app window, dev-only helpers, `oldtv.py` (the copy for a 2017 TV) |
| `icon-src/` | The app icon's source and render script |
| `docs/screenshots/` | The pictures in this README, named by version (a new name per update, so no cache shows an old one) |
| `.claude/` | Claude Code project skills and dev-server config |
| `ROADMAP.md`, `CHANGELOG.md` | The plan (the tasks are GitHub issues), and what changed in each version |

## Credits

Weather data by [Open-Meteo](https://open-meteo.com) (CC BY 4.0). Place search by Open-Meteo geocoding and
[Nominatim](https://nominatim.org), data © OpenStreetMap contributors (ODbL). Radio stations: [Radio Browser](https://www.radio-browser.info/),
[Fallout.FM](http://fallout.fm/) and [GTARadio.net](https://gtaradio.net/) (fan-run). Not affiliated with Samsung or Spotify.

## Licence

MIT, see [LICENSE](LICENSE).
