# Shared settings for deploy.sh and debug.sh (sourced, not run).
# Your TV's address and certificate profile live in tv-env.local.sh, which is not committed (copy tv-env.example.sh).
if [ -f "$ROOT/tv-env.local.sh" ]; then source "$ROOT/tv-env.local.sh"; fi
TV_IP=${TV_IP:-"<your TV's IP, see tv-env.example.sh>"}
TARGET=127.0.0.1:36101          # sdbrelay.py listens here and forwards to the TV
PROFILE=${PROFILE:-"<your certificate profile, see tv-env.example.sh>"}
TIZEN=~/tizen-studio/tools/ide/bin/tizen
SDB=~/tizen-studio/tools/sdb

"$SDB" connect "$TARGET" >/dev/null 2>&1 || true
if ! "$SDB" devices | grep -q "^$TARGET[[:space:]]*device"; then
  echo "Can't reach the TV through the relay. Start it in another tab:"
  echo "  python3 -I \"$ROOT/sdbrelay.py\" $TV_IP"
  echo "and check the TV is on with Developer Mode enabled."
  exit 1
fi
