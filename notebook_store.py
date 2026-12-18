"""Persistent thoughts, review proposals, and approved question history for Intelli."""

from contextlib import closing, contextmanager
import os
import sqlite3
import stat


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


SCHEMA = """
BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS thoughts (
    id INTEGER PRIMARY KEY,
    request_id TEXT NOT NULL UNIQUE,
    text TEXT NOT NULL,
    source TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY,
    version INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS proposals (
    id INTEGER PRIMARY KEY,
    request_id TEXT NOT NULL UNIQUE,
    question_id INTEGER REFERENCES questions(id),
    base_version INTEGER NOT NULL,
    title TEXT NOT NULL,
    current_view TEXT NOT NULL,
    open_question TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('open', 'decided')),
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
    review_note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    reviewed_at TEXT
);
CREATE TABLE IF NOT EXISTS proposal_thoughts (
    proposal_id INTEGER NOT NULL REFERENCES proposals(id),
    position INTEGER NOT NULL,
    thought_id INTEGER NOT NULL REFERENCES thoughts(id),
    PRIMARY KEY (proposal_id, position),
    UNIQUE (proposal_id, thought_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS approved_question_versions
    ON proposals (question_id, base_version) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS proposal_queue ON proposals (status, id);
CREATE INDEX IF NOT EXISTS thought_proposals ON proposal_thoughts (thought_id, proposal_id);
CREATE VIEW IF NOT EXISTS question_summary AS
    SELECT q.id, q.version, p.title, p.current_view, p.open_question, p.state,
           p.reviewed_at AS updated_at
    FROM questions AS q JOIN proposals AS p ON p.question_id = q.id
    WHERE p.status = 'approved' AND p.base_version = q.version - 1;
COMMIT;
"""


def _fields(body, required, optional=()):
    if not isinstance(body, dict):
        raise Problem(400, "Expected a JSON object")
    missing = set(required).difference(body)
    unknown = set(body).difference(required, optional)
    if missing:
        raise Problem(400, "Missing fields: " + ", ".join(sorted(missing)))
    if unknown:
        raise Problem(400, "Unknown fields: " + ", ".join(sorted(unknown)))


def _text(value, name, limit, allow_empty=False):
    if not isinstance(value, str) or len(value) > limit or "\x00" in value:
        raise Problem(400, f"{name} must be text up to {limit} characters")
    if not allow_empty and not value.strip():
        raise Problem(400, f"{name} must contain text")
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        raise Problem(400, f"{name} contains invalid Unicode") from None
    return value


def _number(value, name, minimum=1):
    if type(value) is not int or not minimum <= value <= 2**63 - 1:
        raise Problem(400, f"{name} must be an integer between {minimum} and {2**63 - 1}")
    return value


def _one(row, kind):
    if row is None:
        raise Problem(404, f"{kind} not found")
    return dict(row)


def _proposal_rows(db, rows):
    """Attach ordered source IDs without relying on optional SQLite JSON extensions."""
    records = []
    for row in rows:
        proposal = dict(row)
        linked = db.execute(
            "SELECT thought_id FROM proposal_thoughts WHERE proposal_id = ? ORDER BY position",
            (proposal["id"],),
        )
        proposal["thought_ids"] = [r[0] for r in linked]
        records.append(proposal)
    return records


def _proposal(db, proposal_id):
    row = _one(db.execute("SELECT * FROM proposals WHERE id = ?", (proposal_id,)).fetchone(), "Proposal")
    return _proposal_rows(db, [row])[0]


def _require_version(db, question_id, expected):
    row = _one(db.execute("SELECT version FROM questions WHERE id = ?", (question_id,)).fetchone(), "Question")
    if row["version"] != expected:
        raise Problem(409, "Question has changed. Read its current version and submit a new proposal.")


class Notebook:
    def __init__(self, path):
        self.path = os.fspath(path)
        if self.path in ("", ":memory:"):
            raise ValueError("A notebook requires a persistent database file")
        if os.path.islink(self.path):
            raise ValueError("Choose a regular database file instead of a symbolic link")
        flags = os.O_RDONLY | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
        fd = os.open(self.path, flags, 0o600)
        try:
            mode = os.fstat(fd).st_mode
            if not stat.S_ISREG(mode):
                raise ValueError("Choose a regular file for the notebook database")
            if os.name == "posix" and mode & 0o077:
                raise ValueError("Notebook database permissions are too broad. Run chmod 600 on the database file.")
        finally:
            os.close(fd)
        with closing(sqlite3.connect(self.path, timeout=10)) as db:
            db.executescript(SCHEMA)

    @contextmanager
    def _db(self, write=False):
        with closing(sqlite3.connect(self.path, timeout=10)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")
            try:
                with db:
                    # A writer rechecks every version and idempotency key under the write lock.
                    db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                    yield db
            except sqlite3.OperationalError as exc:
                if "locked" in str(exc).lower() or "busy" in str(exc).lower():
                    raise Problem(503, "Notebook is busy. Retry the request.") from exc
                raise

    def add_thought(self, body):
        _fields(body, ("request_id", "text"), ("source",))
        key = _text(body["request_id"], "request_id", 128)
        text = _text(body["text"], "text", 8000)
        source = _text(body.get("source", ""), "source", 1000, allow_empty=True)
        with self._db(write=True) as db:
            row = db.execute("SELECT * FROM thoughts WHERE request_id = ?", (key,)).fetchone()
            if row is not None:
                if row["text"] != text or row["source"] != source:
                    raise Problem(409, "request_id already used for a different thought")
                return dict(row)
            result = db.execute(
                "INSERT INTO thoughts(request_id, text, source) VALUES (?, ?, ?)", (key, text, source)
            )
            return dict(db.execute("SELECT * FROM thoughts WHERE id = ?", (result.lastrowid,)).fetchone())

    def thought(self, thought_id):
        _number(thought_id, "thought_id")
        with self._db() as db:
            return _one(db.execute("SELECT * FROM thoughts WHERE id = ?", (thought_id,)).fetchone(), "Thought")

    def list_thoughts(self, q="", after=0, unfiled=False):
        _number(after, "after", minimum=0)
        _text(q, "q", 300, allow_empty=True)
        if type(unfiled) is not bool:
            raise Problem(400, "unfiled must be a boolean")
        with self._db() as db:
            rows = db.execute(
                """SELECT t.* FROM thoughts AS t WHERE t.id > ?
                   AND (instr(lower(text), lower(?)) OR instr(lower(source), lower(?)))
                   AND (NOT ? OR NOT EXISTS (
                       SELECT 1 FROM proposal_thoughts AS pt JOIN proposals AS p ON pt.proposal_id = p.id
                       WHERE pt.thought_id = t.id AND p.status IN ('pending', 'approved')
                   )) ORDER BY t.id LIMIT 100""",
                (after, q, q, unfiled),
            )
            return [dict(row) for row in rows]

    def list_questions(self, q="", after=0):
        _number(after, "after", minimum=0)
        _text(q, "q", 300, allow_empty=True)
        with self._db() as db:
            rows = db.execute(
                """SELECT * FROM question_summary WHERE id > ?
                   AND (instr(lower(title), lower(?)) OR instr(lower(current_view), lower(?))
                        OR instr(lower(open_question), lower(?))) ORDER BY id LIMIT 100""",
                (after, q, q, q),
            )
            return [dict(row) for row in rows]

    def question(self, question_id):
        _number(question_id, "question_id")
        with self._db() as db:
            result = _one(db.execute("SELECT * FROM question_summary WHERE id = ?", (question_id,)).fetchone(), "Question")
            rows = db.execute(
                "SELECT * FROM proposals WHERE question_id = ? AND status = 'approved' ORDER BY base_version",
                (question_id,),
            )
            result["history"] = _proposal_rows(db, rows)
            for revision in result["history"]:
                revision["version"] = revision["base_version"] + 1
            evidence = db.execute(
                """SELECT t.* FROM thoughts AS t WHERE t.id IN (
                       SELECT pt.thought_id FROM proposal_thoughts AS pt JOIN proposals AS p
                       ON p.id = pt.proposal_id WHERE p.question_id = ? AND p.status = 'approved'
                   ) ORDER BY t.id""",
                (question_id,),
            )
            result["thoughts"] = [dict(row) for row in evidence]
            return result

    def propose(self, body):
        _fields(body, ("request_id", "base_version", "title", "current_view", "open_question",
                       "state", "reason", "thought_ids"), ("question_id",))
        key = _text(body["request_id"], "request_id", 128)
        question_id = body.get("question_id")
        if question_id is not None:
            _number(question_id, "question_id")
        version = _number(body["base_version"], "base_version", minimum=0)
        if (question_id is None) != (version == 0):
            raise Problem(400, "New questions require base_version 0; existing questions require their current version")
        title = _text(body["title"], "title", 240)
        view = _text(body["current_view"], "current_view", 8000)
        open_question = _text(body["open_question"], "open_question", 2000, allow_empty=True)
        state = body["state"]
        if state not in ("open", "decided"):
            raise Problem(400, "state must be open or decided")
        reason = _text(body["reason"], "reason", 2000)
        ids = body["thought_ids"]
        if not isinstance(ids, list) or not 1 <= len(ids) <= 50:
            raise Problem(400, "thought_ids must be an array of 1 to 50 distinct existing thought IDs")
        for thought_id in ids:
            _number(thought_id, "thought_ids entry")
        if len(set(ids)) != len(ids):
            raise Problem(400, "thought_ids must be distinct")
        with self._db(write=True) as db:
            row = db.execute("SELECT id FROM proposals WHERE request_id = ?", (key,)).fetchone()
            if row:
                prior = _proposal(db, row["id"])
                # Approval gives a new question its ID. Its original request still referred to no question.
                original_target = prior["question_id"] if prior["base_version"] else None
                if original_target == question_id and all(prior[k] == v for k, v in body.items() if k != "question_id"):
                    return prior
                raise Problem(409, "request_id already used for a different proposal")
            if question_id is not None:
                _require_version(db, question_id, version)
            placeholders = ", ".join("?" for _ in ids)
            found = db.execute(f"SELECT count(*) FROM thoughts WHERE id IN ({placeholders})", ids).fetchone()[0]
            if found != len(ids):
                raise Problem(404, "A referenced thought was not found")
            cursor = db.execute(
                """INSERT INTO proposals(request_id, question_id, base_version, title, current_view,
                                         open_question, state, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (key, question_id, version, title, view, open_question, state, reason),
            )
            proposal_id = cursor.lastrowid
            db.executemany(
                "INSERT INTO proposal_thoughts(proposal_id, position, thought_id) VALUES (?, ?, ?)",
                ((proposal_id, i, t) for i, t in enumerate(ids)),
            )
            return _proposal(db, proposal_id)

    def list_proposals(self, status="pending", after=0):
        _number(after, "after", minimum=0)
        if status not in ("pending", "approved", "rejected", "all"):
            raise Problem(400, "status must be pending, approved, rejected or all")
        with self._db() as db:
            if status == "all":
                rows = db.execute("SELECT * FROM proposals WHERE id > ? ORDER BY id LIMIT 100", (after,))
            else:
                rows = db.execute(
                    "SELECT * FROM proposals WHERE status = ? AND id > ? ORDER BY id LIMIT 100", (status, after)
                )
            return _proposal_rows(db, rows)

    def proposal(self, proposal_id):
        _number(proposal_id, "proposal_id")
        with self._db() as db:
            return _proposal(db, proposal_id)

    def decide(self, proposal_id, body):
        _number(proposal_id, "proposal_id")
        _fields(body, ("decision",), ("note",))
        if body["decision"] not in ("approve", "reject"):
            raise Problem(400, "decision must be approve or reject")
        status = "approved" if body["decision"] == "approve" else "rejected"
        note = _text(body.get("note", ""), "note", 2000, allow_empty=True)
        with self._db(write=True) as db:
            proposal = _proposal(db, proposal_id)
            if proposal["status"] != "pending":
                if proposal["status"] == status and proposal["review_note"] == note:
                    return proposal
                raise Problem(409, "This proposal already has a different review")
            question_id = proposal["question_id"]
            if status == "approved":
                if question_id is None:
                    question_id = db.execute("INSERT INTO questions(version) VALUES (1)").lastrowid
                else:
                    _require_version(db, question_id, proposal["base_version"])
                    db.execute("UPDATE questions SET version = version + 1 WHERE id = ?", (question_id,))
            db.execute(
                """UPDATE proposals SET status = ?, question_id = ?, review_note = ?,
                   reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?""",
                (status, question_id, note, proposal_id),
            )
            return _proposal(db, proposal_id)
