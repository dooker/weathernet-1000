// Copy to spotify-config.js (not committed), or let spotify_auth.py write it for you:
//   python3 -I spotify_auth.py <your-spotify-client-id>
// clientId: from your app at https://developer.spotify.com/dashboard
// refreshToken: written by spotify_auth.py after you sign in. Keep it private: it is a login to your account.
window.SPOTIFY = { "clientId": "your-client-id", "refreshToken": "written-by-spotify_auth.py" };
