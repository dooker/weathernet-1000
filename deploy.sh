#!/bin/bash
# Build, sign, install and launch a Tizen web app on the TV.
# Usage: ./deploy.sh <app-folder>      e.g. ./deploy.sh weathernet-1000
# Needs: sdbrelay.py running (sdb reaches the TV through 127.0.0.1:36101)
#        and your Samsung certificate profile (PROFILE in tv-env.local.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "${1:?usage: ./deploy.sh <app-folder>}" && pwd)"
source "$ROOT/tv-env.sh"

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
cd "$APP_DIR"
rm -rf .buildResult
"$TIZEN" build-web -- . >/dev/null
"$TIZEN" package -t wgt -s "$PROFILE" -- .buildResult >/dev/null
# The TV's installer fails on file names with spaces.
mv .buildResult/*.wgt .buildResult/app.wgt
"$TIZEN" install -n app.wgt -s "$TARGET" -- .buildResult | tail -1
"$TIZEN" run -p "$APP_ID" -s "$TARGET" | tail -1
