# WeatherNet 1000: to do

Recommended option first in each item.

## Principle: the app asks for what it's missing

Nothing personal is built into the app. On first launch, and whenever something is missing or stops working, the app asks the viewer for it on the TV and remembers the answer in the TV's app storage (`localStorage`):

| Data | When missing | Required? |
|---|---|---|
| Location | The loader estimates it from the internet address and marks it [APPROX]; if that fails, the position popup asks (item 1) | Yes: the weather needs it |
| Spotify login | The music panel shows "Link Spotify" with a QR code (item 2) | No: weather works without it. "Skip" hides the prompt until it's opened from Settings |
| Spotify login expired or revoked | The same QR prompt, saying "Login expired" | No |
| Settings (flicker on/off, saved places, profiles) | Sensible defaults | No |

Every prompt needs a working state for: waiting for the viewer, in progress, failed (with retry), skipped, and stored data from an older app version.

A **Settings screen** (one remote key, for example the blue key) lets the viewer change all of it later: places, Spotify profiles (add, switch, remove), flicker.

## 0. Before the repo goes public

- [ ] Remove the built-in Spotify login: the app no longer loads `spotify-config.js`. Keep `spotify_auth.py` only if a dev shortcut is still wanted, or delete it
- [x] Remove the fixed home location from `app.js` (done with item 1)
- [x] Add `.gitignore` (2026-12-10): `weathernet-1000/spotify-config.js`, `.tv-token`, `**/.buildResult/`, `__pycache__/`, `.DS_Store`, `.claude/settings.local.json`, `tv-env.local.sh`, `.dev-chrome/`, `dev/server.log`
- [x] TV address and certificate profile moved to an uncommitted `tv-env.local.sh`, with a committed `tv-env.example.sh` (2026-12-10). The deploy skill no longer names the address or the Mac's folders.
- [x] `weathernet-1000/spotify-config.example.js` shows what the Spotify login file looks like.
- [x] `chmod 600 .tv-token` (2026-12-10; `tv-env.local.sh` too)
- [x] Add `README.md` (2026-12-10): what it is, what you need, setup, local development
- [x] `git init` with a clean first commit, then check `git ls-files` before pushing (done 2026-12-10: github.com/dooker/weathernet-1000, public, v1.1.0)

## 1. Location: part of the loader, asked on the TV when missing

Done 2026-12-10 (`places.js`, loader steps in `boot.js`, flow in `app.js`), tested in the browser; not yet on the TV.

- [x] **Saved place:** loader line `Grid lock: Tampere, Pirkanmaa` OK at 10 %, then loading goes on.
- [x] **No saved place:** `Coordinate memory: empty` ERR, then the sub-step `└ Triangulating via net uplink` while the internet-address estimate runs (ipapi.co, ipwho.is as backup). Found: `└ Net fix: Helsinki [APPROX]` OK, and loading goes on. The loader holds at 14 % until the position is known.
- [x] **Estimate fails too:** `└ Triangulation failed` ERR, `Human operator input required`, and the position popup opens over the loader (console panel design, red ERR block). Type a place, ▼ into the list, OK to pick; Back retries the estimate. The loader waits and doesn't give up while the popup is open.
- [x] **[APPROX]** after the place name in W-01 while the estimate is in use. The estimate is not saved, so the next launch estimates again until a place is picked.
- [x] **▲ in the console** opens the same popup to set a new place. With the field empty it lists saved places (newest first, "● In use").
- [x] Dev helper: `?noip` makes the estimate fail, to test the popup.
- [x] **Districts and street addresses** (2026-12-10): typing searches towns (Open-Meteo); OK or the TV keyboard's Done also searches OpenStreetMap (Nominatim), so city districts like `Kallio` and street addresses like `Mannerheimintie 1` are found. Nominatim's rules: no search-as-you-type, at most one request a second, credit "© OpenStreetMap" (shown in the status line).
- [x] **Own keyboard** (2026-12-10): the popup draws its own letter grid (◀ ▶ ▲ ▼, OK types; Space, Clear, ⌫, Search), so the TV's keyboard never opens. Matches are listed beside it; ▶ past the last key moves into the list. A Bluetooth or USB keyboard types straight in.
- [x] **Suggestions while typing** (2026-12-10): matching saved places appear at once, marked "● Saved", then town matches.
- [x] The app stays full size if the TV keyboard ever opens (`fit()` in `app.js`).
- [ ] Remove saved places (not built yet; the list keeps the last 8).
- [ ] **"Locating..." after picking a place.** When a place is picked in the position popup (or ▲ changes it), W-01's title shows `LOCATING` for a random 1 to 2 seconds before the new place name and its forecast appear. The dots after it animate while it waits (`LOCATING.` → `LOCATING..` → `LOCATING...`), in place of today's static `LOCATING` with the red block (screenshot 2026-12-10).
- [ ] **Match names run out of the popup** (screenshot 2026-12-10, `TAMPERE` typed): long rows like `TAMPEREEN KESKUSTA 61.50N 23.76E` and `TAMPERE-PIRKKALA AIRPORT 61.…` spill past the popup's right edge, and the area is cut to `PIRKANMA…` while there's room. Fix in `places.js` / `style.css`: give each row a fixed grid (name, area, coordinates), shrink the name's font like the song title (`fitTrack`) or cut it with `…`, keep the coordinates right-aligned inside the box, and drop the area first when space runs out. Check with the longest names (`Tampere-Pirkkala Airport`, a street with a house number).
- [ ] Search offline state ("Geo-index offline · OK to retry") is built but not tested.

## 2. Spotify: login on the TV, several profiles

Spotify has no "enter a code on your TV" login for third-party apps, so the login has to run on a phone. The TV can't receive the phone's answer directly, so a small relay passes it over.

- [ ] **QR login.** The TV creates a one-time secret (PKCE) and shows a QR code. The phone opens Spotify's login, and Spotify sends it to a small static page that passes the one-time login code to the TV through the relay. The code is useless without the secret, which never leaves the TV.
- [x] **Relay: ntfy.sh** (decided 2026-12-10). Free public message service, no server of our own.
  - The TV makes a random, unguessable topic name for each login and sends it as Spotify's `state` value.
  - The redirect page reads `state` and `code` and posts the code to `https://ntfy.sh/<state>`.
  - The TV polls `https://ntfy.sh/<state>/json?poll=1` every 2 seconds while the QR code is showing, then trades the code (plus its secret) for a login with Spotify.
  - The QR code expires after 5 minutes: show "Expired · OK for a new code". If ntfy.sh can't be reached, say so and offer retry.
- [ ] **Redirect page:** a static HTTPS page (`login.html`, about 20 lines). Spotify needs one fixed address, registered in the Spotify developer dashboard. Free GitHub Pages needs a public repo, so end-to-end login works once the repo is public; until then, test by opening the login link in the Mac's browser (not a phone) with the redirect page on the local dev server, since Spotify allows `http://127.0.0.1` addresses.
- [ ] **Profiles:** store one login per person, named from Spotify's `/v1/me`. "Who's listening?" picker in Settings; the TV speaker follows the chosen profile.
- [ ] **Spotify's limit:** in Development mode only users added by email in the developer dashboard (User Management) can log in; 25 at last check, confirm the current limit. Wider access needs Spotify's approval.
- About 1 to 2 days, including the relay and redirect page.

## 3. Layout: room for more views

Today: a sidebar (7-day carousel, log, system status) and two panels in the main area, W-01 weather and W-02 music. The remote uses ◀ ▶ for days, OK for refresh, Play, and Back. ▲ ▼ and the four color keys are free (Settings would take one).

- [x] **Screen structure as data** (done 2026-12-10, `weathernet-1000/layout.js`): `SIDEBAR` (fixed, left), `SLOTS` W-01 and W-02 (right), `VIEWS` MET (weather) and TV (Spotify on this TV), and `LAYOUT` = which view sits in which slot. The panels are built from it; a new view is one entry in `VIEWS`.
- [ ] **A. Pages of panels (recommended).** Turn each panel into a module (`id`, `title`, `render()`, `onKey()`). The main area shows one page of two panels; ▲ ▼ switches pages, and the sidebar shows which page you're on (for example `PAGE 1/3 · MET + AUD`). Color keys jump straight to a page. About half a day for the structure.
- [ ] **B. Focus and expand.** ◀ ▶ ▲ ▼ move a highlight between panels; OK opens the highlighted one full size, Back closes it. More flexible, but conflicts with ◀ ▶ for days.
- [ ] **C. Auto-rotate.** Pages cycle every 20 to 30 seconds; any key pauses it. Can be added on top of A.

View ideas: hourly detail, rain radar (RainViewer, free), air quality and pollen (Open-Meteo), sunrise and daylight, a large clock.

## 4. Local dev: see changes without building to the TV

Run `python3 -I dev/server.py`, then open http://127.0.0.1:8770. Standard library only, no npm packages. `?demo` still fakes a playing song.

- [x] **Live reload in the browser** (done 2026-12-10, `dev/server.py` + `dev/client.js`). Saving CSS swaps the styles in place; saving anything else reloads the page and skips the loader show (except after a change to `boot.js` or `boot.css`).
- [x] **Keyboard stand-ins** for the remote: Esc or Backspace = Back, Space = Play/Pause, 1 to 4 = color keys. Typing in a text field stays typing. (`tizen.*` calls were already guarded, so no stubs needed.)
- [x] **`?reset`** clears everything the app stored, then removes itself from the address.
- [ ] **B. Live on the TV too.** A one-time "dev shell" build that loads the app from the Mac's dev server; then OK (refresh) on the TV shows changes with no build. Dev only. About 1 to 2 hours.
- [ ] **Not recommended:** the Tizen TV emulator. Slow to start, adds little over A.

## 5. Idea: the screen flickers a little from time to time

An old CRT feel to match the scanlines (`.scan`) already there.

- [ ] At random intervals, every 20 to 90 seconds, dim the whole screen slightly for 100 to 200 ms. Optionally a one-line horizontal jitter or a brief brightness roll.
- [ ] Keep it subtle and safe: about 5 to 10 % brightness change, never more than 3 flickers per second.
- [ ] On/off in Settings; skip it while the boot screen runs.
- About 30 minutes. Try it in the browser first.

## 6. Back button and a CRT switch-off when the app closes

How Back works today (`app.js`, key 10009):
- With a later day picked (◀ ▶), Back returns to today.
- On today, Back closes the app: it calls `tizen.application.getCurrentApplication().exit()` and the app is gone at once.

Which ways of leaving the app can show an animation:
- **Back:** yes. The app closes itself, so it can play the animation first and call `exit()` afterwards.
- **Home, Exit, Source, power off:** no. The TV handles these keys itself and hides the app straight away; the app only gets a `visibilitychange` event when it is already off the screen.

- [x] **Old-school CRT switch-off on Back** (2026-12-10, `switchOff()` in `app.js`): the picture squeezes into a bright line (0.84 s), the line shrinks to a dot (to 1.6 s), the dot fades (2 s), then `exit()`. Checked on the TV.
- [x] A second Back press during the animation closes at once; other keys are ignored meanwhile.
- [x] ~~Switch-on~~: built, then removed on request (2026-12-10). Only the close animation stays.
- [x] Both run as CSS animations (transform and opacity only): drawn frame by frame from JavaScript the TV managed 3 frames a second, as CSS about 50.
- [ ] Decide later whether Back should first go back through pages and Settings (items 3 and 2) before closing; the switch-off then plays only on the last Back.
- About 1 hour. Try it in the browser (Esc = Back with the dev server); on the TV check that `exit()` still runs after the animation.

## 7. Song title changes are typed, letter by letter

Today `setTrack()` in `app.js` swaps the title in one go, then shrinks long titles to fit.

- [x] **Type in** (built 2026-12-10, `setTrack()` in `app.js`, not on the TV yet): on a new song the old title goes at once and the new one types in behind a block cursor, about 45 ms a letter with a little jitter; the cursor blinks three times and goes. (Overtyping the old title was tried first and dropped.)
- [x] The font size for the new title is worked out before typing starts.
- [x] Only a real song change types. Status messages (no playback, errors) and the first title after the loader appear at once. A change mid-way starts the new title from the beginning.
- [x] `?demo` now changes songs every 15 seconds, to watch it without Spotify.
- [ ] **One title size for every song.** Today `fitTrack()` shrinks each title on its own (76 px down to 40 px in 4 px steps), so the size jumps when songs change: a short title is huge, the next long one small. Use one fixed size for all titles, the smaller one: about 54 px, the same as the idle message (`.track.idle`). Titles that still don't fit end in `…` (`text-overflow` is already on). Drop the shrink loop from `fitTrack()`. Check with the longest demo title and a short one. About 15 minutes.
- [ ] Later: the same effect for the artist line and the place name.

## 8. "Play on TV" needs a key the Smart Remote doesn't have

Today the remote's Play / Pause key (codes 415, 19, 10252) moves Spotify playback to the TV, and the footer says "▶ PLAY ON TV". Your Samsung Smart Remote has no such key, so the feature can't be reached.

- [ ] **A. OK plays on TV (recommended).** Give OK to "Play on TV" while music plays elsewhere, and "Pause" while it plays on the TV. Manual refresh (OK today) is hardly needed: the forecast refreshes itself every 15 minutes, and refresh can move into the position popup or Settings. The footer hint changes with the state. Keep the Play key working on remotes and keyboards that have it.
- [ ] **B. Long-press OK** for Play on TV, short OK stays refresh. Hidden; few people find a long press.
- [ ] **C. Remove it from the TV.** People pick "WeatherNet 1000" in the Spotify app on their phone (Spotify Connect), which already works. Drop the footer hint. Simplest, but loses the one-button start.
- About 1 hour for A.

## 9. ◀ ▶ moves only the sidebar; W-01 always shows today

Today ◀ ▶ changes `state.day`, so W-01 (MET) switches to that day and the sidebar's 7-day card follows and stops rotating.

- [ ] ◀ ▶ step the sidebar's 7-DAY OUTLOOK card only and pause its auto-rotation (the brighter "pinned" frame shows it's under control).
- [ ] W-01 stays on today: current temperature, feels-like, humidity, the 24 h trace.
- [ ] Back unpins the card and goes back to rotating; a second Back closes the app (item 6).
- [ ] Optional: unpin by itself after about 30 s without a key press.
- [ ] Update the footer hint: "◀ ▶ 7-DAY OUTLOOK".
- About 20 minutes.

## 10. Channel button changes views

The remote's channel key (CH ▲ ▼, codes 427 and 428 on Samsung) is free in the app today. Use it to step between views, like changing channels on an old TV.

- [ ] CH ▲ ▼ switch pages of panels (item 3 A); ▲ ▼ on the arrows stay free for the position popup and lists.
- [ ] A short CRT "channel change" between pages: a quick flash or static and the new channel number, for example `CH 02 · RADAR`.
- [ ] The sidebar shows the current channel; the footer hint says `CH ▲▼ VIEWS`.
- [ ] Register the keys with `tvinputdevice.registerKey('ChannelUp')` and `'ChannelDown'`, or the TV keeps them for its own channels.
- [ ] Check the Smart Remote: its channel rocker may send different codes. Log `keyCode` on the TV first.
- About 1 hour on top of item 3 A.

## 11. Swiping on a tablet or phone

The app also runs in a browser (`dev/server.py`, or any static host), but it only reacts to the remote and a keyboard. On a tablet or phone it should work by touch.

- [ ] Swipe ◀ ▶ on the 7-DAY OUTLOOK card steps the days (same as ◀ ▶ on the remote, item 9).
- [ ] Swipe ▲ ▼ on the main area changes views (same as CH ▲ ▼, item 10).
- [ ] Tap opens things: the place name opens the position popup, a match picks it, a key on the popup keyboard types (or the device's own keyboard opens instead).
- [ ] Back: a swipe down on the popup closes it; the browser's back gesture doesn't close the app.
- [ ] Layout: the 1920×1080 stage is scaled by `fit()`; on a portrait phone it's tiny. Decide: letterbox and ask to rotate, or a portrait layout (sidebar under the main area).
- [ ] Footer hints change to touch words ("SWIPE DAYS") on a touch device.
- About 2 hours for swipes and taps; a portrait layout is a day more.

## Suggested build order

1. ~~Local dev with live reload (item 4)~~ done.
2. ~~Location in the loader and the position popup (item 1)~~ done; a Settings screen is still to come.
3. Spotify QR login and profiles (item 2), through ntfy.sh.
4. Remove the built-in login and location, then the rest of section 0.
5. Pages (item 3) and flicker (item 5).
