"""Relay 127.0.0.1:<local-port> to a TV's sdb port, so sdb can use
`sdb connect 127.0.0.1:<local-port>` when macOS blocks sdb from the LAN.

Usage: python3 -I sdbrelay.py <tv-ip> [local-port]   (Ctrl-C to stop)
"""
import socket, sys, threading

TV = sys.argv[1]
LOCAL = int(sys.argv[2]) if len(sys.argv) > 2 else 36101


def pipe(src, dst):
    try:
        while True:
            data = src.recv(65536)
            if not data:
                break
            dst.sendall(data)
    except OSError:
        pass
    finally:
        for s in (src, dst):
            try:
                s.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass


srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(("127.0.0.1", LOCAL))  # loopback only: nothing on the network can use it
srv.listen(8)
print(f"Relaying 127.0.0.1:{LOCAL} -> {TV}:26101  (Ctrl-C to stop)")
while True:
    client, addr = srv.accept()
    try:
        tv = socket.create_connection((TV, 26101), timeout=10)
        tv.settimeout(None)
    except OSError as e:
        print("Could not reach the TV:", e)
        client.close()
        continue
    print("sdb connection opened")
    threading.Thread(target=pipe, args=(client, tv), daemon=True).start()
    threading.Thread(target=pipe, args=(tv, client), daemon=True).start()
