#!/bin/bash
# Build, sign, install and launch a Tizen web app on the TV.
# Usage: ./deploy.sh <app-folder>      e.g. ./deploy.sh weathernet-1000
#        ./deploy.sh --dev-shell <app-folder>   the dev shell instead (#16): a page that opens the app from
#          this computer's dev server (python3 -I dev/server.py --lan), so a save reloads the app on the TV,
#          no build. Same app id; ./deploy.sh <app-folder> puts the normal app back.
#          DEV_URL=http://host:port/ overrides the address (default: this computer's address, port 8770).
#        ./deploy.sh --old-tv <app-folder>      a copy for a TV from 2017 (Tizen 3.0), made by dev/oldtv.py.
#          Start the relay with that TV's address; OLD_TV_PROFILE in tv-env.local.sh names its certificate profile.
# Needs: sdbrelay.py running (sdb reaches the TV through 127.0.0.1:36101)
#        and your Samsung certificate profile (PROFILE in tv-env.local.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
SHELL_BUILD=""; OLD_TV=""
if [ "${1:-}" = "--dev-shell" ]; then SHELL_BUILD=1; shift; elif [ "${1:-}" = "--old-tv" ]; then OLD_TV=1; shift; fi
APP_DIR="$(cd "${1:?usage: ./deploy.sh [--dev-shell | --old-tv] <app-folder>}" && pwd)"
source "$ROOT/tv-env.sh"

if [ -n "$SHELL_BUILD" ]; then
  IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
  DEV_URL="${DEV_URL:-http://${IP:?no network address found: set DEV_URL=http://host:8770/}:8770/}"
  SHELL_DIR="$(mktemp -d)"
  trap 'rm -rf "$SHELL_DIR"' EXIT
  cp "$APP_DIR/config.xml" "$APP_DIR/icon.png" "$SHELL_DIR/"
  sed "s#__DEV_URL__#$DEV_URL#" "$ROOT/dev/devshell.html" > "$SHELL_DIR/index.html"
  # the shell moves on to a page from the network: let the app's own window open it
  perl -pi -e 's#(<access origin="\*" subdomains="true"/>)#$1\n    <tizen:allow-navigation>*</tizen:allow-navigation>#' "$SHELL_DIR/config.xml"
  echo "Dev shell: the TV opens $DEV_URL (start python3 -I dev/server.py --lan)"
  APP_ID=$(sed -nE 's/.*tizen:application id="([^"]+)".*/\1/p' "$APP_DIR/config.xml")
  cd "$SHELL_DIR"
  "$TIZEN" build-web -- . >/dev/null
  "$TIZEN" package -t wgt -s "$PROFILE" -- .buildResult >/dev/null
  mv .buildResult/*.wgt .buildResult/app.wgt
  "$TIZEN" install -n app.wgt -s "$TARGET" -- .buildResult | tail -1
  "$TIZEN" run -p "$APP_ID" -s "$TARGET" | tail -1
  exit 0
fi

# Up to 1.2.0 the Spotify login was a file in the app folder; it would end up in the package.
if [ -f "$APP_DIR/spotify-config.js" ]; then
  echo "$APP_DIR/spotify-config.js holds an old Spotify login and would go into the package. Delete it: the TV links Spotify with a QR code now." >&2; exit 1
fi
# The home's Spotify app goes into the package (a Client ID is not a secret), so the glyph can carry it.
if [[ ! "${SPOTIFY_CLIENT_ID:-}" =~ ^[0-9a-f]{32}$ ]]; then
  echo "No valid SPOTIFY_CLIENT_ID in tv-env.local.sh: the app runs without music. See the README, \"Spotify app\"." >&2
  SPOTIFY_CLIENT_ID=""
fi
printf "// Written by deploy.sh from tv-env.local.sh: this home's Spotify app. Not a secret.\nwindow.SPOTIFY_CLIENT_ID = '%s';\n" \
  "$SPOTIFY_CLIENT_ID" > "$APP_DIR/spotify-client.js"
trap 'rm -f "$APP_DIR/spotify-client.js"' EXIT
# The version shown in the loader must match config.xml's.
VER=$(sed -nE 's/.* version="([0-9.]+)" viewmodes.*/\1/p' "$APP_DIR/config.xml")
if [ -f "$APP_DIR/index.html" ] && grep -q 'id="bt-ver"' "$APP_DIR/index.html" && ! grep -q "id=\"bt-ver\">$VER<" "$APP_DIR/index.html"; then
  echo "Version mismatch: config.xml says $VER, index.html's bt-ver doesn't. Update both." >&2; exit 1
fi
APP_ID=$(sed -nE 's/.*tizen:application id="([^"]+)".*/\1/p' "$APP_DIR/config.xml")
if [ -n "$OLD_TV" ]; then
  OLD_DIR="$(mktemp -d)"
  trap 'cd "$ROOT"; rm -rf "$OLD_DIR"; rm -f "$APP_DIR/spotify-client.js"' EXIT
  python3 -I "$ROOT/dev/oldtv.py" "$OLD_DIR"
  cd "$OLD_DIR"
  "$TIZEN" build-web -- . >/dev/null
  "$TIZEN" package -t wgt -s "${OLD_TV_PROFILE:-$PROFILE}" -- .buildResult >/dev/null
  mv .buildResult/*.wgt .buildResult/app.wgt
  put() { "$TIZEN" install -n app.wgt -s "$TARGET" -- .buildResult 2>&1 | grep -E "successfully installed|install failed" || true; }
  said=$(put)
  if [[ "$said" != *"successfully installed"* ]]; then
    # These TVs first want the certificate's list of devices, once for each new certificate.
    # The tool sends the profile that is active in Certificate Manager.
    "$TIZEN" install-permit -s "$TARGET" | tail -1
    said=$(put)
  fi
  echo "${said:-The TV gave no answer to the install.}"
  [[ "$said" == *"successfully installed"* ]] || exit 1
  "$TIZEN" run -p "$APP_ID" -s "$TARGET" | tail -1
  exit 0
fi
cd "$APP_DIR"
rm -rf .buildResult
"$TIZEN" build-web -- . >/dev/null
"$TIZEN" package -t wgt -s "$PROFILE" -- .buildResult >/dev/null
# The TV's installer fails on file names with spaces.
mv .buildResult/*.wgt .buildResult/app.wgt
"$TIZEN" install -n app.wgt -s "$TARGET" -- .buildResult | tail -1
"$TIZEN" run -p "$APP_ID" -s "$TARGET" | tail -1
