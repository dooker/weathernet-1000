# WeatherNet 1000: roadmap

The work itself is in [GitHub issues](https://github.com/dooker/weathernet-1000/issues). This page holds
the principle behind it and the order to build it in. What's already built is in [CHANGELOG.md](CHANGELOG.md).

## Principle: the app asks for what it's missing

Nothing personal is built into the app. On first launch, and whenever something is missing or stops working,
the app asks the viewer for it on the TV and remembers the answer in the TV's app storage (`localStorage`).

| Data | When missing | Required? |
| --- | --- | --- |
| Location | The loader estimates it from the internet address and marks it [APPROX]; if that fails, the position popup asks (built) | Yes: the weather needs it |
| Spotify login | The music panel shows "UPLINK SPOTIFY" with a glyph (a QR code) ([#8](https://github.com/dooker/weathernet-1000/issues/8), in 1.3.0) | No: weather works without it. SKIP AUDIO in the button row or Settings › Audio hides the prompt and brings it back (#11) |
| Spotify login expired or revoked | The same glyph, titled "UPLINK LOST" | No |
| Music without a Spotify login | Online radio in its own view, W-08 FM, no login ([#45](https://github.com/dooker/weathernet-1000/issues/45), next version) | No |
| Settings (flicker, glitch, saved places, profiles, theme) | Sensible defaults: flicker on, theme CLASSIC, the glitch on only in SENTINEL, BBS and IMPERIUM | No |

Every prompt needs a working state for: waiting for the viewer, in progress, failed (with retry), skipped,
and stored data from an older app version.

A Settings screen ([#11](https://github.com/dooker/weathernet-1000/issues/11)) lets the viewer change all of it later.

## Build order

Every open issue is in this list, in the order to build it. Closed ones stay under their release until it
ships. A new issue goes where it fits (see [Working with issues](#working-with-issues)).

### 1. Still open from 1.2.0

1.2.0 was released on 2026-12-11 (see [CHANGELOG.md](CHANGELOG.md)). These two wait for the TV:

- [ ] [#22](https://github.com/dooker/weathernet-1000/issues/22) OK starts the sound when the TV blocks it (built, needs the TV check once the TV blocks sound)
- [ ] [#19](https://github.com/dooker/weathernet-1000/issues/19) Spotify stops on the TV after a while (watching 1.2.0 on the TV; #20 to #22 are its sure fixes)

### 2. Music on the TV

Spotify allows at most 5 accounts per developer app, and asking every listener to make their own app was ruled out
(decided 2026-12-14). So Spotify stays for the household, and online radio (#45) is the music for everyone else:
it comes before #9, which now serves only the household's accounts.

- [x] [#8](https://github.com/dooker/weathernet-1000/issues/8) Spotify login on the TV with a QR code (released in 1.3.0)
- [x] [#38](https://github.com/dooker/weathernet-1000/issues/38) A new Spotify account can be added: say clearly when it isn't on the roster (built: ACCESS DENIED, the login stays, OK retries; next version; check on the TV)
- [x] [#45](https://github.com/dooker/weathernet-1000/issues/45) Online radio: music for anyone, no login and no limit on listeners (built as its own view, W-08 FM, apart from Spotify, decided 2026-12-26; next version; check HLS stations and the sound handover on the TV)
- [ ] [#9](https://github.com/dooker/weathernet-1000/issues/9) Spotify profiles: several logins on one TV (household only, up to 5 on the roster; after #45)

### 3. Settings screen

Themes (#25) restyle everything, so anything built before them (#17, #18, #24) uses the CSS colour variables, not fixed reds.

- [x] [#11](https://github.com/dooker/weathernet-1000/issues/11) Settings screen: POSITION, PLACES, AUDIO, DISPLAY (next version)
- [x] [#6](https://github.com/dooker/weathernet-1000/issues/6) Remove saved places (in Settings; next version)
- [x] [#10](https://github.com/dooker/weathernet-1000/issues/10) The screen flickers a little: a switch in Settings (next version; check on the TV)
- [x] [#39](https://github.com/dooker/weathernet-1000/issues/39) A remote press during the screen glitch shows at once: the press cuts the glitch short (built, with a shorter, rarer glitch and its own switch per theme; next version; check on the TV)
- [x] [#25](https://github.com/dooker/weathernet-1000/issues/25) Themes: CLASSIC, SENTINEL red, BUNKER green, BBS yellow, saved on the TV (next version; check on the TV)

### 4. Navigation and more views

Buttons first: they decide how every action is reached, so pages and touch build on them.

- [x] [#17](https://github.com/dooker/weathernet-1000/issues/17) Legend becomes buttons: arrows and OK only, shorter views (next version)
- [x] [#7](https://github.com/dooker/weathernet-1000/issues/7) "Play on TV" from the Samsung Smart Remote (solved by #17: PLAY ON TERMINAL; next version)
- [x] [#40](https://github.com/dooker/weathernet-1000/issues/40) Buttons and controls are easy to see from the sofa: bigger and brighter (next version; check on the TV)
- [x] [#12](https://github.com/dooker/weathernet-1000/issues/12) Pages of panels: room for more views (solved by #13's roller)
- [x] [#13](https://github.com/dooker/weathernet-1000/issues/13) Channel key changes views, and live-data views to fill the channels (in 1.4.0; all seven views stay, decided 2026-12-14)
- [x] [#41](https://github.com/dooker/weathernet-1000/issues/41) Channel change like an old TV: static and the views' names, only on a jump (Back home, full view), with the glitch switch (next version)
- [x] [#14](https://github.com/dooker/weathernet-1000/issues/14) Swiping and tapping on a tablet or phone; a portrait phone asks to be turned (next version)

### 5. Laptop app

The same console on a laptop. Comes after the Spotify login (#8), so no personal login is packaged, and after
the buttons (#17), so a mouse can press everything.

- [ ] [#26](https://github.com/dooker/weathernet-1000/issues/26) Run the app on a laptop: a desktop version you start with a double-click (needs #8; anyone gets music through #45's radio)

### 6. Any time: look and small extras

No order: each stands on its own.

- [x] [#18](https://github.com/dooker/weathernet-1000/issues/18) Animated dot-matrix weather icons, 90s style (next version; check on the TV)
- [x] [#24](https://github.com/dooker/weathernet-1000/issues/24) The app version in the sidebar's dotted area (in 1.2.0)
- [x] [#29](https://github.com/dooker/weathernet-1000/issues/29) The app version after the title on the loading screen: WEATHERNET 1000 [V1.2.0] (next version)
- [x] [#31](https://github.com/dooker/weathernet-1000/issues/31) Sidebar badge above the yellow border, full sidebar width (next version)
- [x] [#32](https://github.com/dooker/weathernet-1000/issues/32) W-02: source, operator, archive as label rows, narrower wave, Spotify volume in the header (before #15: it reshapes the artist line; next version)
- [x] [#15](https://github.com/dooker/weathernet-1000/issues/15) Type in the artist line and the place name too (after #32: the OPERATOR row; next version)
- [x] [#33](https://github.com/dooker/weathernet-1000/issues/33) A shorter switch-off: the CRT closing animation in about 1 second (next version)

### Dev tools

- [x] [#16](https://github.com/dooker/weathernet-1000/issues/16) See changes on the TV without building: `./deploy.sh --dev-shell` (built; check on the TV)

## Working with issues

- One issue per piece of work that can ship on its own; the steps are a checklist inside it.
- Labels: `bug`, `enhancement`, `idea` (not decided yet), `spotify`, `remote` (keys and navigation), `dev-tools`, `needs-check` (built, not checked yet).
- Every open issue is in the build order. A new one goes into the step it belongs to: next to the issues it builds on or changes, as `needs #n` or `solved by #n` when it depends on one, and into a new step only when it fits none. If it changes the order of what's already there, move those items too. A closed issue gets `[x]`; a step is removed once its release ships.
- A commit that finishes an issue says so: `Fixes #3`. The issue closes when it reaches `main`.
- A release gets a milestone with the same name as its version, and its changes go into CHANGELOG.md.
