"""Local dev server for WeatherNet 1000: serves weathernet-1000/ and updates the browser on every save.

Run:  python3 -I dev/server.py            then open http://127.0.0.1:8770
      python3 -I dev/server.py --port 9000

- Saving a .css file swaps the styles in place; saving anything else reloads the page.
  After a reload the loader is skipped, unless the change was to boot.js or boot.css.
- Remote keys on the keyboard: arrows and Enter as on the remote, Esc or Backspace = Back
  (in a text field only Esc),
  Space = Play/Pause, 1 2 3 4 = red, green, yellow, blue.
- Add ?reset to the address to clear everything the app stored (location, Spotify logins,
  settings) and see the first launch again. Add ?noip to make the internet-address position
  lookup fail, which brings up the position popup in the loader.

The helpers (dev/client.js) are added to pages by this server only; they never reach the TV.
Standard library only.
"""
import argparse, json, os, re, sys, threading, time
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "weathernet-1000")
CLIENT = os.path.join(ROOT, "dev", "client.js")
WATCH = (APP, os.path.dirname(CLIENT))
TAG = '<script src="/__dev/client.js"></script>'
BOOT_ID = str(time.time_ns())  # lets open pages notice a server restart

changed = threading.Condition()
latest = {"n": 0, "msg": None}


def snapshot():
    files = {}
    for base in WATCH:
        for d, dirs, names in os.walk(base):
            dirs[:] = [x for x in dirs if not x.startswith(".")]  # skips .buildResult
            for name in names:
                if name.startswith("."):
                    continue
                p = os.path.join(d, name)
                try:
                    files[p] = os.stat(p).st_mtime_ns
                except FileNotFoundError:
                    pass
    return files


def watch():
    old = snapshot()
    while True:
        time.sleep(0.25)
        new = snapshot()
        if new == old:
            continue
        time.sleep(0.1)  # editors often write in steps: let the save finish
        new = snapshot()
        paths = sorted(p for p in set(old) | set(new) if old.get(p) != new.get(p))
        old = new
        if not paths:
            continue
        rel = [os.path.relpath(p, ROOT) for p in paths]
        kind = "css" if all(p.endswith(".css") for p in paths) else "reload"
        with changed:
            latest["n"] += 1
            latest["msg"] = {"kind": kind, "files": rel}
            changed.notify_all()
        print(("styles: " if kind == "css" else "reload: ") + ", ".join(rel), flush=True)


def spotify_client_js():
    """The home's Spotify Client ID, from SPOTIFY_CLIENT_ID in tv-env.local.sh (or the environment)."""
    cid = os.environ.get("SPOTIFY_CLIENT_ID", "")
    try:
        for line in open(os.path.join(ROOT, "tv-env.local.sh")):
            m = re.match(r"\s*SPOTIFY_CLIENT_ID=[\"']?([0-9a-f]{32})", line)
            if m: cid = m.group(1)
    except OSError:
        pass
    return ("window.SPOTIFY_CLIENT_ID = '%s';\n" % cid).encode()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=APP, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_request(self, code="-", size="-"):
        try:
            if int(code) >= 400:
                super().log_request(code, size)
        except (TypeError, ValueError):
            pass

    def do_GET(self):
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if path == "/__dev/client.js":
            return self.send_bytes(open(CLIENT, "rb").read(), "text/javascript; charset=utf-8")
        if path == "/__dev/events":
            return self.events()
        if path == "/spotify-client.js":  # deploy.sh writes this into the package; here it comes from tv-env.local.sh
            return self.send_bytes(spotify_client_js(), "text/javascript; charset=utf-8")
        if path == "/login.html":  # the phone page of the Spotify link (docs/login.html, GitHub Pages in production)
            return self.send_bytes(open(os.path.join(ROOT, "docs", "login.html"), "rb").read(), "text/html; charset=utf-8")
        if path == "/favicon.ico":  # the app's own icon in the browser tab
            return self.send_bytes(open(os.path.join(APP, "icon.png"), "rb").read(), "image/png")
        fs = self.translate_path(path)
        if os.path.isdir(fs) and path.endswith("/"):
            fs = os.path.join(fs, "index.html")
        if fs.endswith(".html") and os.path.isfile(fs):
            html = open(fs, encoding="utf-8").read()
            i = html.find("<head>")
            html = html[:i + 6] + "\n" + TAG + html[i + 6:] if i >= 0 else TAG + html
            return self.send_bytes(html.encode("utf-8"), "text/html; charset=utf-8")
        return super().do_GET()

    def send_bytes(self, body, ctype):
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def events(self):
        self.close_connection = True
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        seen = latest["n"]
        try:
            self.wfile.write(f"event: hello\ndata: {BOOT_ID}\n\n".encode())
            self.wfile.flush()
            while True:
                with changed:
                    changed.wait_for(lambda: latest["n"] != seen, timeout=15)
                    n, msg = latest["n"], latest["msg"]
                if n != seen:
                    seen = n
                    self.wfile.write(f"data: {json.dumps(msg)}\n\n".encode())
                else:
                    self.wfile.write(b": ping\n\n")  # keeps the line open, and finds closed tabs
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass


def main():
    ap = argparse.ArgumentParser(description="WeatherNet 1000 dev server with live reload.")
    ap.add_argument("--port", type=int, default=8770)
    args = ap.parse_args()
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    except OSError:
        sys.exit(f"Port {args.port} is in use. Another dev server may be running; stop it or use --port.")
    server.daemon_threads = True
    threading.Thread(target=watch, daemon=True).start()
    print(f"WeatherNet 1000 dev server: http://127.0.0.1:{args.port}  (Ctrl-C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == "__main__":
    main()
