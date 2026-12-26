# Copy to tv-env.local.sh (not committed) and put in your TV's address.
# Find it on the TV: Settings > General > Network > Network Status > IP Settings.
TV_IP=192.168.1.50
# Samsung certificate profile from Tizen Studio's Certificate Manager (a TV certificate that lists your TV).
PROFILE=MyTV
# Only for ./deploy.sh --old-tv (a 2017 TV): its certificate profile, if it is not the one above.
#OLD_TV_PROFILE=MyOldTV
# Client ID of your home's Spotify developer app (README, "Spotify app"). It goes into the app package:
# a Client ID is not a secret. Leave it empty and the app runs without music.
SPOTIFY_CLIENT_ID=
