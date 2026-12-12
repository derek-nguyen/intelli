"""Exercise the notebook through its HTTP interface with an isolated database."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier, Thread
import unittest

from notebook_api import create_server


AGENT = "agent-test-only-0123456789-abcdefghijklmnopqrstuvwxyz"
REVIEWER = "reviewer-test-only-0123456789-abcdefghijklmnopqrstuvwxyz"


class NotebookApiTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.db_path = Path(directory.name) / "notebook.sqlite3"
        self.start_server()
        self.addCleanup(self.stop_server)

    def start_server(self):
        self.server = create_server(("127.0.0.1", 0), self.db_path, AGENT, REVIEWER)
        self.thread = Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.02})
        self.thread.start()

    def stop_server(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def request(self, method, path, body=None, token=AGENT):
        headers = {}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if body is not None:
            headers["Content-Type"] = "application/json"
            if not isinstance(body, bytes):
                body = json.dumps(body).encode("utf-8")
        conn = HTTPConnection(*self.server.server_address[:2], timeout=5)
        try:
            conn.request(method, path, body, headers)
            response = conn.getresponse()
            data = response.read().decode("utf-8")
            if "json" in response.getheader("Content-Type", ""):
                data = json.loads(data)
            return response.status, data
        finally:
            conn.close()

    def get(self, path, token=AGENT):
        status, result = self.request("GET", path, token=token)
        self.assertEqual(status, 200, result)
        return result

    def create(self, path, body, token=AGENT):
        status, result = self.request("POST", path, body, token)
        self.assertIn(status, (200, 201), result)
        return result

    def thought(self):
        return self.create("/v1/thoughts", {
            "request_id": "thought-1", "text": "I enjoy exploring new topics.", "source": "journal",
        })

    def proposal_body(self, thought_id, **changes):
        return {
            "request_id": "proposal-1", "base_version": 0,
            "title": "What do I enjoy?", "current_view": "I enjoy exploring.",
            "open_question": "Which topic next?", "state": "open",
            "reason": "Connect the observation to a question.", "thought_ids": [thought_id],
            **changes,
        }

    def review(self, proposal, decision, note="", token=REVIEWER):
        return self.request("POST", f"/v1/proposals/{proposal['id']}/review",
                            {"decision": decision, "note": note}, token)

    def test_credentials_and_public_entry_points(self):
        self.assertIn("html", self.get("/review", token=None).lower())
        spec = self.get("/openapi.json", token=None)
        self.assertIn("post", spec["paths"]["/v1/proposals"])
        self.assertEqual(spec["servers"][0]["url"], "/")
        self.assertEqual(self.get("/v1/session"), {"role": "agent", "can_review": False})
        self.assertEqual(self.get("/v1/session", REVIEWER), {"role": "reviewer", "can_review": True})
        for method, path, body in [
            ("GET", "/v1/session", None),
            ("GET", "/v1/thoughts", None), ("GET", "/v1/questions", None),
            ("GET", "/v1/proposals", None), ("POST", "/v1/thoughts", {}),
        ]:
            for token in (None, "incorrect"):
                with self.subTest(method=method, path=path, token=token):
                    self.assertEqual(self.request(method, path, body, token)[0], 401)
        original = self.create("/v1/thoughts", {"request_id": "human-1", "text": "An observation."}, REVIEWER)
        self.assertEqual(self.get(f"/v1/thoughts/{original['id']}")["text"], original["text"])

    def test_approved_proposal_is_retryable_and_survives_restart(self):
        thought = self.thought()
        proposal_body = self.proposal_body(thought["id"])
        proposed = self.create("/v1/proposals", proposal_body)
        self.assertEqual(self.create("/v1/proposals", proposal_body)["id"], proposed["id"])
        self.assertEqual(self.get("/v1/questions")["items"], [])
        self.assertEqual(self.review(proposed, "approve", token=AGENT)[0], 403)
        self.assertEqual(self.get("/v1/proposals?status=pending", REVIEWER)["items"][0]["id"], proposed["id"])
        original = self.get(f"/v1/thoughts/{thought['id']}", REVIEWER)
        self.assertEqual((original["text"], original["source"]), (thought["text"], "journal"))

        status, approved = self.review(proposed, "approve", "Matches my view.")
        self.assertEqual(status, 200, approved)
        self.assertEqual(self.review(proposed, "approve", "Matches my view.")[0], 200)
        self.assertEqual(self.review(proposed, "reject", "Changed my mind.")[0], 409)
        self.assertEqual(self.create("/v1/proposals", proposal_body)["id"], proposed["id"])
        self.stop_server()
        self.start_server()

        self.assertEqual(self.get("/v1/proposals?status=pending")["items"], [])
        resolved = self.get(f"/v1/proposals/{proposed['id']}")
        self.assertEqual((resolved["status"], resolved["review_note"]), ("approved", "Matches my view."))
        question = self.get(f"/v1/questions/{resolved['question_id']}")
        self.assertEqual((question["version"], question["current_view"]), (1, proposal_body["current_view"]))
        self.assertEqual([event["thought_ids"] for event in question["history"]], [[thought["id"]]])

    @unittest.skipUnless(os.name == "posix", "requires POSIX file modes")
    def test_existing_database_requires_owner_only_access(self):
        self.assertEqual(self.db_path.stat().st_mode & 0o077, 0)
        restored = self.db_path.with_name("restored.sqlite3")
        restored.touch()
        restored.chmod(0o644)
        with self.assertRaisesRegex(ValueError, "chmod 600"):
            create_server(("127.0.0.1", 0), restored, AGENT, REVIEWER)
        self.assertEqual(restored.stat().st_size, 0)

    def test_concurrent_reviews_preserve_history_and_return_feedback(self):
        thought = self.thought()
        body = self.proposal_body(thought["id"])
        first = self.create("/v1/proposals", body)
        status, approved = self.review(first, "approve")
        self.assertEqual(status, 200, approved)
        revisions = [
            self.create("/v1/proposals", dict(body, question_id=approved["question_id"], base_version=1,
                                             request_id=f"rev-{i}", current_view=f"Revised view {i}.",
                                             state="decided", open_question=""))
            for i in (1, 2)
        ]
        barrier = Barrier(2)

        def approve(revision):
            barrier.wait(timeout=5)
            return self.review(revision, "approve")[0]

        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(approve, revisions))
        self.assertCountEqual(statuses, [200, 409])
        winner, loser = revisions[statuses.index(200)], revisions[statuses.index(409)]
        question = self.get(f"/v1/questions/{approved['question_id']}")
        self.assertEqual((question["version"], question["current_view"]), (2, winner["current_view"]))
        self.assertEqual((question["state"], question["open_question"]), ("decided", ""))
        self.assertEqual(len(question["history"]), 2)
        self.assertEqual(self.get(f"/v1/proposals/{loser['id']}")["status"], "pending")
        note = "Please revisit the approved change."
        self.assertEqual(self.review(loser, "reject", note)[0], 200)
        self.assertEqual(self.review(loser, "reject", note)[0], 200)
        self.assertEqual(self.get("/v1/proposals?status=rejected")["items"][0]["review_note"], note)
        self.assertEqual(self.get(f"/v1/questions/{approved['question_id']}"), question)

    def test_unfiled_inbox_tracks_review_outcomes(self):
        thought = self.thought()

        def inbox_ids():
            return [row["id"] for row in self.get("/v1/thoughts?unfiled=true")["items"]]

        self.assertEqual(inbox_ids(), [thought["id"]])
        body = self.proposal_body(thought["id"])
        first = self.create("/v1/proposals", body)
        self.assertEqual(inbox_ids(), [])
        self.assertEqual(self.review(first, "reject", "Keep the question open.")[0], 200)
        self.assertEqual(inbox_ids(), [thought["id"]])
        revised = self.create("/v1/proposals", dict(body, request_id="proposal-2",
                                                   current_view="I am still exploring."))
        self.assertEqual(inbox_ids(), [])
        self.assertEqual(self.review(revised, "approve")[0], 200)
        self.assertEqual(inbox_ids(), [])
        self.assertEqual(self.get(f"/v1/thoughts/{thought['id']}")["text"], thought["text"])

    def test_input_validation_retries_and_recall(self):
        original = self.thought()
        self.assertEqual(self.thought()["id"], original["id"])
        changed = {"request_id": "thought-1", "text": "Different text."}
        self.assertEqual(self.request("POST", "/v1/thoughts", changed)[0], 409)
        second = self.create("/v1/thoughts", {"request_id": "thought-2", "text": "Sketch a notebook."})
        self.assertEqual([t["id"] for t in self.get("/v1/thoughts?q=notebook")["items"]], [second["id"]])
        remaining = self.get(f"/v1/thoughts?after={original['id']}")
        self.assertEqual([t["id"] for t in remaining["items"]], [second["id"]])
        self.assertIn("next_after", remaining)
        for invalid in [b"{", [], {"request_id": "no-text"}, {"request_id": "bad", "text": "  "}]:
            with self.subTest(body=invalid):
                self.assertEqual(self.request("POST", "/v1/thoughts", invalid)[0], 400)
        body = self.proposal_body(original["id"])
        for changes in [{"state": "invalid"}, {"thought_ids": []}, {"base_version": 1}]:
            with self.subTest(changes=changes):
                self.assertEqual(self.request("POST", "/v1/proposals", dict(body, **changes))[0], 400)
        missing_evidence = dict(body, thought_ids=[second["id"] + 1])
        self.assertEqual(self.request("POST", "/v1/proposals", missing_evidence)[0], 404)
        self.assertEqual(self.get("/v1/proposals")["items"], [])
        self.create("/v1/proposals", body)
        self.assertEqual(self.request("POST", "/v1/proposals", dict(body, title="Changed title"))[0], 409)


if __name__ == "__main__":
    unittest.main()
