#!/bin/bash
# Render icon-src/weathernet-icon.html to weathernet-1000/icon.png (512x512) with headless Chrome.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=512,512 --virtual-time-budget=6000 \
  --screenshot="$ROOT/weathernet-1000/icon.png" "file://$ROOT/icon-src/weathernet-icon.html" 2>/dev/null
sips -g pixelWidth -g pixelHeight "$ROOT/weathernet-1000/icon.png" | tail -2
