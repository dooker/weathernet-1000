"""Run a JavaScript expression in the app on the TV through DevTools (after ./debug.sh).

Usage: python3 -I cdp_eval.py "<js expression>" [port]
"""
import base64, json, os, socket, struct, sys, urllib.request

EXPR = sys.argv[1]
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 9222

pages = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json", timeout=5))
ws_url = next(p["webSocketDebuggerUrl"] for p in pages if p.get("type") == "page")
host_port, path = ws_url[len("ws://"):].split("/", 1)
host, port = host_port.split(":")

s = socket.create_connection((host, int(port)), timeout=10)
key = base64.b64encode(os.urandom(16)).decode()
s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {host_port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
           f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
buf = b""
while b"\r\n\r\n" not in buf:
    buf += s.recv(4096)
head, buf = buf.split(b"\r\n\r\n", 1)
if b" 101 " not in head.split(b"\r\n")[0]:
    sys.exit("DevTools refused the connection")


def recv_exact(n):
    global buf
    while len(buf) < n:
        chunk = s.recv(65536)
        if not chunk:
            raise EOFError
        buf += chunk
    out, buf = buf[:n], buf[n:]
    return out


def read_msg():
    b1, b2 = recv_exact(2)
    n = b2 & 0x7F
    if n == 126:
        n = struct.unpack(">H", recv_exact(2))[0]
    elif n == 127:
        n = struct.unpack(">Q", recv_exact(8))[0]
    return recv_exact(n)


payload = json.dumps({"id": 1, "method": "Runtime.evaluate",
                      "params": {"expression": EXPR, "returnByValue": True}}).encode()
mask = os.urandom(4)
n = len(payload)
hdr = bytes([0x81, 0x80 | n]) if n < 126 else bytes([0x81, 0x80 | 126]) + struct.pack(">H", n)
s.sendall(hdr + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))

while True:
    msg = json.loads(read_msg())
    if msg.get("id") == 1:
        res = msg.get("result", {})
        if "exceptionDetails" in res:
            print("JS error:", res["exceptionDetails"].get("text"))
        else:
            print(json.dumps(res.get("result", {}).get("value"), indent=2, ensure_ascii=False))
        break
