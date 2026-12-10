#!/usr/bin/env python3
"""Golden Acres 3D — playtest runner (fresh for v6).
Serves the repo over HTTP, runs the CDP driver against Playwright's cached
Chromium (SwiftShader WebGL), prints FEATURES PASS + PLAYTEST PASS on success.
Usage: python3 playtest.py
"""
import http.server
import functools
import os
import socketserver
import subprocess
import sys
import threading

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8907


def main():
    socketserver.TCPServer.allow_reuse_address = True
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    try:
        r = subprocess.run(["node", os.path.join(ROOT, "cdp-driver.mjs")],
                           cwd=ROOT)
        sys.exit(r.returncode)
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
