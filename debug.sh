#!/bin/bash
# Start an installed app on the TV in debug mode and expose DevTools on localhost:9222.
# Usage: ./debug.sh <app-folder> [--deploy]     e.g. ./debug.sh weathernet-1000 --deploy
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "${1:?usage: ./debug.sh <app-folder> [--deploy]}" && pwd)"
source "$ROOT/tv-env.sh"
LOCAL_PORT=9222

APP_ID=$(sed -nE 's/.*tizen:application id="([^"]+)".*/\1/p' "$APP_DIR/config.xml")
if [[ "${2:-}" == "--deploy" ]]; then
  "$ROOT/deploy.sh" "$APP_DIR"
fi

# The TV's debug launch hangs if the app is already running, so stop it first.
"$SDB" -s "$TARGET" shell 0 was_kill "$APP_ID" >/dev/null 2>&1 || true
sleep 1
out=$(timeout 30 "$SDB" -s "$TARGET" shell 0 debug "$APP_ID" 2>&1 || true)
port=$(echo "$out" | sed -nE 's/.*port: ([0-9]+).*/\1/p' | tail -1)
if [[ -z "$port" ]]; then # TVs from 2017 want a time limit as well
  out=$(timeout 30 "$SDB" -s "$TARGET" shell 0 debug "$APP_ID" 300 2>&1 || true)
  port=$(echo "$out" | sed -nE 's/.*port: ([0-9]+).*/\1/p' | tail -1)
fi
if [[ -z "$port" ]]; then
  echo "Could not start debug mode:"; echo "$out"; exit 1
fi

"$SDB" -s "$TARGET" forward --remove "tcp:$LOCAL_PORT" >/dev/null 2>&1 || true
"$SDB" -s "$TARGET" forward "tcp:$LOCAL_PORT" "tcp:$port" >/dev/null

page=""
for _ in 1 2 3 4 5; do
  page=$(curl -s -m 3 "http://127.0.0.1:$LOCAL_PORT/json" | sed -nE 's/.*"webSocketDebuggerUrl": "ws:\/\/([^"]+)".*/\1/p' | head -1)
  [[ -n "$page" ]] && break
  sleep 1
done

echo "$APP_ID running in debug mode (TV port $port -> localhost:$LOCAL_PORT)"
[[ -n "$page" ]] && echo "DevTools: devtools://devtools/bundled/inspector.html?ws=$page"
echo "Or open chrome://inspect in Chrome: the app is listed under Remote Target."
