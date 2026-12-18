"""Local HTTP API for a human-reviewed, agent-managed personal notebook."""
import argparse
import hmac
import ipaddress
import json
import os
import re
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from notebook_store import Notebook, Problem

ROOT = Path(__file__).resolve().parent
BODY_LIMIT = 128 * 1024
MAX_ID = 2**63 - 1


def integer(text, minimum):
    if not re.fullmatch(r"[0-9]{1,19}", text) or not minimum <= int(text) <= MAX_ID:
        raise Problem(400, "Invalid numeric identifier or cursor.")
    return int(text)


class NotebookHandler(BaseHTTPRequestHandler):
    # Request URLs may contain the text of a private memory search.
    def log_message(self, format, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def respond(self, status, value, media_type="application/json"):
        data = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=True).encode()
        self.send_response(status)
        self.send_header("Content-Type", media_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        if media_type == "text/html":
            self.send_header("Content-Security-Policy",
                             "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
                             "connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'")
        if status == 401:
            self.send_header("WWW-Authenticate", 'Bearer realm="Intelli notebook"')
        if status == 405:
            self.send_header("Allow", self.allowed_methods)
        self.end_headers()
        self.wfile.write(data)

    def authenticate(self):
        auth = self.headers.get("Authorization", "")
        scheme, _, token = auth.partition(" ")
        if scheme.lower() == "bearer" and token.isascii():
            for role, expected in self.server.credentials.items():
                if hmac.compare_digest(token, expected):
                    return role
        raise Problem(401, "Valid bearer token required.")

    def body(self):
        if self.headers.get("Transfer-Encoding"):
            raise Problem(400, "Use a Content-Length for the JSON body.")
        if self.headers.get_content_type() != "application/json":
            raise Problem(415, "Send application/json.")
        lengths = self.headers.get_all("Content-Length") or []
        if len(lengths) != 1 or not re.fullmatch("[0-9]{1,12}", lengths[0]):
            raise Problem(400, "A valid Content-Length is required.")
        length = int(lengths[0])
        if length > BODY_LIMIT:
            raise Problem(413, "Request body is too large.")
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError()
            # Reject unpaired Unicode surrogates before passing strings to SQLite.
            json.dumps(payload, ensure_ascii=False).encode("utf-8")
        except (ValueError, RecursionError):
            raise Problem(400, "Expected a JSON object with valid Unicode.")
        return payload

    def require_method(self, *methods):
        if self.command not in methods:
            self.allowed_methods = ", ".join(methods)
            raise Problem(405, "Method not allowed.")

    def dispatch(self):
        # Only accept browser origins served by this loopback listener.
        host = self.headers.get("Host", "")
        port = self.server.server_port
        if host not in {f"127.0.0.1:{port}", f"localhost:{port}"}:
            raise Problem(403, "Use the loopback address of the notebook server.")
        if self.headers.get("Origin") not in (None, f"http://{host}"):
            raise Problem(403, "Cross-origin notebook access is disabled.")
        try:
            uri = urlsplit(self.path)
        except ValueError:
            raise Problem(400, "Invalid request path.")
        path = uri.path
        if path in ("/review", "/openapi.json"):
            self.require_method("GET")
            name, media = ("notebook_review.html", "text/html") if path == "/review" else (
                "notebook.openapi.json", "application/json")
            return self.respond(200, (ROOT / name).read_bytes(), media)
        if path == "/v1/session":
            self.require_method("GET")
            role = self.authenticate()
            return self.respond(200, {"role": role, "can_review": role == "reviewer"})

        match = re.fullmatch(r"/v1/(thoughts|questions|proposals)(?:/([0-9]+)(/review)?)?", path)
        if not match:
            raise Problem(404, "Unknown endpoint.")
        role = self.authenticate()
        resource, identifier, action = match.groups()
        item_id = integer(identifier, 1) if identifier else None
        db = self.server.notebook
        if action:
            if resource != "proposals":
                raise Problem(404, "Unknown endpoint.")
            self.require_method("POST")
            if role != "reviewer":
                raise Problem(403, "A reviewer token is required to decide on a proposal.")
            return self.respond(200, db.decide(item_id, self.body()))
        if item_id is not None:
            self.require_method("GET")
            get = {"thoughts": db.thought, "questions": db.question, "proposals": db.proposal}[resource]
            return self.respond(200, get(item_id))
        if resource == "questions":
            self.require_method("GET")
        else:
            self.require_method("GET", "POST")
        if self.command == "POST":
            write = db.add_thought if resource == "thoughts" else db.propose
            return self.respond(200, write(self.body()))
        try:
            fields = parse_qs(uri.query, keep_blank_values=True, max_num_fields=3)
        except ValueError:
            raise Problem(400, "Invalid query parameters.")
        query_key = "status" if resource == "proposals" else "q"
        allowed_fields = {"after", query_key}
        if resource == "thoughts":
            allowed_fields.add("unfiled")
        if set(fields) - allowed_fields or any(len(v) != 1 for v in fields.values()):
            raise Problem(400, "Unexpected or repeated query parameter.")
        after = integer(fields.get("after", ["0"])[0], 0)
        if resource == "proposals":
            items = db.list_proposals(fields.get("status", ["pending"])[0], after)
        elif resource == "thoughts":
            unfiled = fields.get("unfiled", ["false"])[0]
            if unfiled not in ("true", "false"):
                raise Problem(400, "unfiled must be true or false.")
            items = db.list_thoughts(fields.get("q", [""])[0], after, unfiled == "true")
        else:
            items = db.list_questions(fields.get("q", [""])[0], after)
        self.respond(200, {"items": items, "next_after": items[-1]["id"] if len(items) == 100 else None})

    def handle_request(self):
        try:
            self.dispatch()
        except Problem as exc:
            self.respond(exc.status, {"error": str(exc)})
        except sqlite3.OperationalError:
            self.respond(503, {"error": "Notebook storage is unavailable. Retry shortly."})
        except (ConnectionError, TimeoutError):
            self.close_connection = True

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = handle_request


def create_server(address, db_path, agent_token, review_token):
    if not ipaddress.ip_address(address[0]).is_loopback:
        raise ValueError("Bind the notebook to a loopback address.")
    for token in (agent_token, review_token):
        if not token or not re.fullmatch(r"[!-~]+", token):
            raise ValueError("Set both notebook tokens to nonempty printable ASCII without spaces.")
    if hmac.compare_digest(agent_token, review_token):
        raise ValueError("Use different agent and reviewer tokens.")
    notebook = Notebook(db_path)
    server = ThreadingHTTPServer(address, NotebookHandler)
    server.credentials = {"agent": agent_token, "reviewer": review_token}
    server.notebook = notebook
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--db", type=Path,
                        default=Path.home() / ".local" / "share" / "intelli" / "notebook.sqlite3")
    args = parser.parse_args()
    os.umask(0o077)
    args.db.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        server = create_server(("127.0.0.1", args.port), args.db, os.getenv("INTELLI_AGENT_TOKEN"),
                               os.getenv("INTELLI_REVIEW_TOKEN"))
    except (ValueError, OSError, sqlite3.Error) as exc:
        parser.exit(2, f"Cannot start notebook: {exc}\n")
    with server:
        print(f"Review notebook at http://127.0.0.1:{server.server_port}/review", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
