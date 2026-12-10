"""One-time Spotify login for the TV weather app (Authorization Code + PKCE, no client secret).

1. Create an app at https://developer.spotify.com/dashboard
   - Redirect URI:  http://127.0.0.1:8888/callback
   - API:           Web API
2. Run:  python3 -I spotify_auth.py <client-id>
3. Sign in in the browser window that opens.

Run it again after SCOPES change: an older login can't play sound on the TV.

Writes weathernet-1000/spotify-config.js (client id + refresh token). Then run
./deploy.sh weathernet-1000. The token is never printed.
"""
import base64, hashlib, http.server, json, os, secrets, ssl, sys, threading, urllib.error, urllib.parse, urllib.request, webbrowser

REDIRECT = "http://127.0.0.1:8888/callback"
# streaming + user-read-email + user-read-private: the TV plays sound itself (Web Playback SDK, needs Premium).
# user-modify-playback-state: the remote's Play key moves playback to the TV.
SCOPES = ("user-read-playback-state user-read-currently-playing user-modify-playback-state "
          "streaming user-read-email user-read-private")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "weathernet-1000", "spotify-config.js")

# The python.org installer ships Python without root certificates (until "Install Certificates.command"
# is run), so HTTPS to Spotify fails. Fall back to the bundle macOS keeps up to date.
TLS = ssl.create_default_context()
if not TLS.cert_store_stats()["x509_ca"] and os.path.exists("/etc/ssl/cert.pem"):
    TLS.load_verify_locations("/etc/ssl/cert.pem")

client_id = sys.argv[1] if len(sys.argv) > 1 else input("Spotify client ID: ").strip()
verifier = secrets.token_urlsafe(64)[:96]
challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
state = secrets.token_urlsafe(16)
result = {}


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        q = urllib.parse.urlparse(self.path)
        if q.path != "/callback":
            self.send_response(404); self.end_headers(); return
        params = dict(urllib.parse.parse_qsl(q.query))
        ok = params.get("state") == state and "code" in params
        result.update(params if ok else {"error": params.get("error", "state mismatch")})
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        msg = "Spotify linked. You can close this tab." if ok else "Login failed: " + result["error"]
        self.wfile.write(f"<h2 style='font-family:sans-serif'>{msg}</h2>".encode())
        threading.Thread(target=self.server.shutdown, daemon=True).start()

    def log_message(self, *a):
        pass


server = http.server.HTTPServer(("127.0.0.1", 8888), Handler)
url = "https://accounts.spotify.com/authorize?" + urllib.parse.urlencode({
    "client_id": client_id, "response_type": "code", "redirect_uri": REDIRECT, "scope": SCOPES,
    "code_challenge_method": "S256", "code_challenge": challenge, "state": state})
print("Opening Spotify login in your browser. If it doesn't open, visit:\n" + url)
webbrowser.open(url)
server.serve_forever()

if "code" not in result:
    sys.exit("Login failed: " + result.get("error", "unknown"))

body = urllib.parse.urlencode({"grant_type": "authorization_code", "code": result["code"], "redirect_uri": REDIRECT,
                               "client_id": client_id, "code_verifier": verifier}).encode()
req = urllib.request.Request("https://accounts.spotify.com/api/token", data=body,
                             headers={"Content-Type": "application/x-www-form-urlencoded"})
try:
    tokens = json.load(urllib.request.urlopen(req, timeout=15, context=TLS))
except urllib.error.HTTPError as e:
    sys.exit(f"Token exchange failed: HTTP {e.code} {e.read().decode(errors='replace')[:200]}")
except urllib.error.URLError as e:
    sys.exit(f"Couldn't reach Spotify: {e.reason}")

with open(OUT, "w") as f:
    f.write("// Written by spotify_auth.py. Holds your Spotify login for this TV app: don't share it.\n")
    f.write("window.SPOTIFY = " + json.dumps({"clientId": client_id, "refreshToken": tokens["refresh_token"]}) + ";\n")
os.chmod(OUT, 0o600)
print("Saved login to weathernet-1000/spotify-config.js. Now run: ./deploy.sh weathernet-1000")
