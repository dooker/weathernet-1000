#!/bin/bash
# Open the app in its own small window: a separate Chrome app window (no tabs or address bar),
# 960x540, with its own profile in .dev-chrome/ so it never mixes with your normal Chrome.
# It keeps running behind other windows (no paused boot animation), at 100% zoom (the page scales the 1920x1080 stage to fit).
# DevTools on 127.0.0.1:9223 (python3 -I cdp_eval.py "<js>" 9223). Starts the dev server (dev/server.py, live reload) first if it isn't running.
# Usage: dev/window.sh [query]   e.g. dev/window.sh reset   (clears stored data)   dev/window.sh sound
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT=8770
URL="http://localhost:$PORT/${1:+?$1}"

if ! curl -s -o /dev/null -m 2 "http://localhost:$PORT/"; then
  echo "Starting the dev server on port $PORT (log: dev/server.log)"
  nohup python3 -I "$ROOT/dev/server.py" --port "$PORT" >"$ROOT/dev/server.log" 2>&1 &
  for _ in $(seq 1 25); do curl -s -o /dev/null -m 1 "http://localhost:$PORT/" && break; sleep 0.2; done
fi

open -na "Google Chrome" --args \
  --user-data-dir="$ROOT/.dev-chrome" --no-first-run --no-default-browser-check \
  --remote-debugging-port=9223 --app="$URL" --window-size=960,568 --window-position=80,80 \
  --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding
echo "Opened $URL"
