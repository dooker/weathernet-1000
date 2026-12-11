# WeatherNet 1000: roadmap

The work itself is in [GitHub issues](https://github.com/dooker/weathernet-1000/issues). This page holds
the principle behind it and the order to build it in. What's already built is in [CHANGELOG.md](CHANGELOG.md).

## Principle: the app asks for what it's missing

Nothing personal is built into the app. On first launch, and whenever something is missing or stops working,
the app asks the viewer for it on the TV and remembers the answer in the TV's app storage (`localStorage`).

| Data | When missing | Required? |
| --- | --- | --- |
| Location | The loader estimates it from the internet address and marks it [APPROX]; if that fails, the position popup asks (built) | Yes: the weather needs it |
| Spotify login | The music panel shows "Link Spotify" with a QR code ([#8](https://github.com/dooker/weathernet-1000/issues/8)) | No: weather works without it. "Skip" hides the prompt until it's opened from Settings |
| Spotify login expired or revoked | The same QR prompt, saying "Login expired" | No |
| Settings (flicker, saved places, profiles) | Sensible defaults | No |

Every prompt needs a working state for: waiting for the viewer, in progress, failed (with retry), skipped,
and stored data from an older app version.

A Settings screen ([#11](https://github.com/dooker/weathernet-1000/issues/11)) lets the viewer change all of it later.

## Build order

1. **[Milestone 1.2.0](https://github.com/dooker/weathernet-1000/milestone/1): small fixes and polish.**
   Long place names (#1), one song title size (#2), "Locating..." (#3), ◀ ▶ for the 7-day card only (#4),
   the place search's offline state (#5), and the sure fixes for Spotify stopping on the TV (#19):
   weather retries (#20), the speaker resumes after reconnecting (#21), OK starts blocked sound (#22).
2. **Spotify login on the TV** (#8), then profiles (#9). This removes the built-in login, the last
   personal data in the app package.
3. **Settings screen** (#11), with saved places (#6) and flicker (#10).
4. **Pages of panels** (#12) and the channel key (#13), then touch (#14).
5. Any time: buttons in the bottom legend (#17, idea; also solves #7 and helps #14), "Play on TV" from the Smart Remote (#7), more typed text (#15), live changes on the TV (#16), animated weather icons (#18, idea).

## Working with issues

- One issue per piece of work that can ship on its own; the steps are a checklist inside it.
- Labels: `bug`, `enhancement`, `idea` (not decided yet), `spotify`, `remote` (keys and navigation), `dev-tools`, `needs-check` (built, not checked yet).
- A commit that finishes an issue says so: `Fixes #3`. The issue closes when it reaches `main`.
- A release gets a milestone with the same name as its version, and its changes go into CHANGELOG.md.
