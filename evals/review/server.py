#!/usr/bin/env python3
"""Local review server for the synthetic traces. Standard library only.

    python3 evals/review/server.py [--port 8765]

Serves index.html and three endpoints, bound to 127.0.0.1 only:
    GET  /api/samples       the traces in evals/synthetic/traces.jsonl
    GET  /api/annotations   your notes: {"annotations": [...], "reviewed": [...]}
    POST /api/annotations   replace your notes (the page saves on every change)

Notes are written to evals/review/error_discovery_data/annotations.json.
The traces are synthetic and the server never sends anything off this machine.
"""

import argparse
import json
import os
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
TRACES = os.path.normpath(os.path.join(HERE, "..", "synthetic", "traces.jsonl"))
DATA_DIR = os.path.join(HERE, "error_discovery_data")
ANNOTATIONS = os.path.join(DATA_DIR, "annotations.json")
MAX_BODY = 2_000_000
EMPTY = {"annotations": [], "reviewed": []}


def read_samples():
    with open(TRACES, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def read_annotations():
    try:
        with open(ANNOTATIONS, encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict) and isinstance(data.get("annotations"), list):
            return {"annotations": data["annotations"], "reviewed": data.get("reviewed", [])}
    except (FileNotFoundError, json.JSONDecodeError):
        pass
    return dict(EMPTY)


def write_annotations(data):
    os.makedirs(DATA_DIR, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=DATA_DIR, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    os.replace(tmp, ANNOTATIONS)  # atomic: a crash never leaves half a file


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype="application/json"):
        raw = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            with open(os.path.join(HERE, "index.html"), "rb") as f:
                self._send(200, f.read(), "text/html")
        elif path == "/api/samples":
            self._send(200, read_samples())
        elif path == "/api/annotations":
            self._send(200, read_annotations())
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path.split("?")[0] != "/api/annotations":
            return self._send(404, {"error": "not found"})
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return self._send(400, {"error": "bad body size"})
        try:
            data = json.loads(self.rfile.read(length))
            if not isinstance(data.get("annotations"), list) or not isinstance(data.get("reviewed"), list):
                raise ValueError("expected {annotations: [], reviewed: []}")
        except (ValueError, AttributeError) as e:
            return self._send(400, {"error": str(e)})
        write_annotations({"annotations": data["annotations"], "reviewed": data["reviewed"]})
        self._send(200, {"ok": True})

    def log_message(self, *args):  # keep the terminal quiet
        pass


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    port = ap.parse_args().port
    n = len(read_samples())
    print(f"Reviewing {n} synthetic traces. Open http://127.0.0.1:{port}  (Ctrl+C to stop)")
    print(f"Notes save to {os.path.relpath(ANNOTATIONS)}")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
