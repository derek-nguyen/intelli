"""Offline regression fixtures for filing_fetch.py; no test contacts the SEC."""
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import filing_fetch as fetch


TICKER = "DEMO"
CIK = 1234567
PAD = "CIK0001234567"
ANNUAL = ("10-K", "2026-02-20", "2025-12-31", "0007654321-26-000008", "annual2025.htm")
QUARTER = ("10-Q", "2026-11-03", "2026-09-27", "0007654321-26-000072", "q3-2026.htm")
STALE = ("10-K", "2025-02-21", "2024-12-31", "0007654321-25-000008", "annual2024.htm")
AMEND = ("10-K/A", "2026-11-10", "2025-12-31", "0007654321-26-000073", "amended.htm")
COLS = ("form", "filingDate", "reportDate", "accessionNumber", "primaryDocument")
HTML = b'''<!doctype html><html><head><title>hidden metadata</title></head><body>
<ix:header><ix:hidden><p>do not display</p></ix:hidden></ix:header>
<div style="display: none !important"><div>also hidden</div></div>
<style>hidden css</style><script>hidden js</script><p hidden>hidden html</p>
<span aria-hidden="true">hidden a11y</span>
<p>Synthetic test: an <b>operator</b> completed a <ix:nonNumeric>review</ix:nonNumeric>.</p>
<table><tr><th>Revenue</th><td>123</td></tr><tr><th>Costs</th><td>80</td></tr></table>
<div>Buyer &amp; seller</div></body></html>'''
EXPECTED_TEXT = "Synthetic test: an operator completed a review.\n\nRevenue 123\n\nCosts 80\n\nBuyer & seller"


def columns(*rows):
    return {key:[row[i] for row in rows] for i,key in enumerate(COLS)}


def document_url(row):
    return fetch.ARCHIVES + f"{CIK}/{row[3].replace('-','')}/{row[4]}"


class Response(io.BytesIO):
    def __init__(self, data, headers=None):
        super().__init__(data)
        self.headers = headers or {}

    def getcode(self):
        return 200


class FilingFetchTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cache = self.root / "cache"
        self.client = fetch.Sources(None, self.cache, offline=True)
        self.save(fetch.TICKERS_URL, {
            "0":{"ticker":"DEMO", "cik_str":CIK}, "1":{"ticker":"DEMO-A", "cik_str":CIK}
        })
        self.history((QUARTER, AMEND, STALE, ANNUAL))
        self.save(document_url(ANNUAL), HTML)
        self.save(document_url(QUARTER), HTML)

    def save(self, url, value):
        data = value if isinstance(value, bytes) else json.dumps(value).encode()
        fetch.atomic_write(fetch.cache_path(self.cache,url),data)

    def history(self, rows, files=()):
        self.save(fetch.SUBMISSIONS + PAD + ".json", {
            "name":"Synthetic Fixture Co", "cik":str(CIK),
            "filings":{"recent":columns(*rows),"files":list(files)}
        })

    def run_cli(self,*extra):
        env = os.environ.copy()
        env.pop("SEC_USER_AGENT", None)
        return subprocess.run([sys.executable, fetch.__file__, *map(str,extra)],
                              env=env,capture_output=True,check=False)

    def test_offline_cli_selects_latest_exact_form_and_deduplicates_classes(self):
        output = self.root / "out.json"
        result = self.run_cli("demo","DEMO.A","DEMO","--offline","--cache-dir",self.cache,"-o",output)
        self.assertEqual(result.returncode,0,result.stderr.decode())
        self.assertEqual(result.stdout,b"")
        saved = output.read_bytes()
        package = json.loads(saved)
        self.assertEqual(package["format"],"filing-desk-sources-v1")
        self.assertEqual(package["errors"],[])
        self.assertEqual([r["accession"] for r in package["filings"]],[ANNUAL[3],QUARTER[3]])
        for row,record in zip((ANNUAL,QUARTER),package["filings"]):
            self.assertEqual(record,{"ticker":TICKER,"company":"Synthetic Fixture Co","form":row[0],
                             "filed":row[1],"period":row[2],"accession":row[3],
                             "url":document_url(row),"text":EXPECTED_TEXT})
        self.assertEqual(self.run_cli("DEMO","--offline","--cache-dir",self.cache).stdout,saved)

    def test_partial_package_for_unknown_ticker_and_missing_document(self):
        fetch.cache_path(self.cache,document_url(ANNUAL)).unlink()
        result = self.run_cli("DEMO","NONE","--offline","--cache-dir",self.cache)
        self.assertEqual(result.returncode,1)
        package = json.loads(result.stdout)
        self.assertEqual([f["form"] for f in package["filings"]],["10-Q"])
        self.assertEqual([e["ticker"] for e in package["errors"]],["DEMO","NONE"])

    def test_historical_lookup_and_no_amendment_substitution(self):
        suffix = PAD + "-submissions-001.json"
        self.history((QUARTER,AMEND),[{"name":suffix,"filingTo":"2026-03-01"}])
        self.save(fetch.SUBMISSIONS+suffix,columns(STALE,ANNUAL))
        package = fetch.make_package([TICKER],self.client)
        self.assertEqual(package["errors"],[])
        self.assertEqual(package["filings"][0]["accession"],ANNUAL[3])
        self.history((QUARTER,AMEND))
        package = fetch.make_package([TICKER],self.client)
        self.assertEqual(package["errors"][0]["form"],"10-K")
        self.assertEqual(len(package["filings"]),1)

    def test_missing_historical_page_does_not_mask_newer_results(self):
        suffix = PAD+"-submissions-001.json"
        self.history((QUARTER,AMEND),[{"name":suffix,"filingTo":"2026-03-01"}])
        package = fetch.make_package([TICKER],self.client)
        self.assertIn("incomplete",package["errors"][0]["message"])
        self.assertEqual([f["form"] for f in package["filings"]],["10-Q"])

    def test_malformed_document_path_and_missing_period_are_partial(self):
        for field,bad in ((4,"https://another.invalid/x.htm"),(4,"../../x.htm"),(2,"2026-13-01")):
            row = list(ANNUAL)
            row[field] = bad
            self.history((row,QUARTER))
            with self.subTest(field=field,bad=bad):
                package = fetch.make_package([TICKER],self.client)
                self.assertEqual([f["form"] for f in package["filings"]],["10-Q"])
                self.assertEqual([e["form"] for e in package["errors"]],["10-K"])

    def test_input_and_offline_guards(self):
        self.assertEqual(self.run_cli("DEMO").returncode,2)
        self.assertEqual(self.run_cli("DEMO","--offline").returncode,2)
        self.assertEqual(self.run_cli("bad/ticker","--cache-dir",self.cache,"--offline").returncode,2)
        self.assertEqual(self.run_cli(*[f"T{i}" for i in range(9)],"--offline","--cache-dir",self.cache).returncode,2)
        self.assertFalse(fetch.validate_identity("bot"))
        self.assertFalse(fetch.validate_identity("Old Contact qa@example.org\nEnd"))
        self.assertTrue(fetch.validate_identity("Offline fixture qa@example.invalid"))

    def test_extraction_and_denial_check(self):
        self.assertEqual(fetch.extract_text(HTML),EXPECTED_TEXT)
        self.assertIn("one\n\ntwo",fetch.extract_text(b"<html><p>one</p><div>two</div></html>"))
        self.assertEqual(fetch.extract_text("<html><p>It’s a test.</p></html>".encode("cp1252")),"It’s a test.")
        for data in (b"%PDF-JUNK", b"<html><div>Request Rate Threshold Exceeded</div></html>"):
            with self.assertRaises(fetch.FilingError):
                fetch.extract_text(data)
        with patch.object(fetch,"MAX_TEXT",len(EXPECTED_TEXT)-1), self.assertRaisesRegex(fetch.FilingError,"characters"):
            fetch.extract_text(HTML)

    def test_response_bounds_deadline_and_untrusted_url(self):
        self.assertEqual(fetch.read_bounded(io.BytesIO(b"1234"),4),b"1234")
        with self.assertRaisesRegex(fetch.FilingError,"byte limit"):
            fetch.read_bounded(io.BytesIO(b"12345"),4)
        with self.assertRaisesRegex(fetch.FilingError,"time limit"):
            fetch.read_bounded(io.BytesIO(b"1"),4,deadline=0)
        for url in ("https://www.sec.gov.evil/files/something","https://www.sec.gov/files/../other",
                    "http://www.sec.gov/files/x","https://www.sec.gov/files/x?u=1"):
            with self.assertRaises(fetch.FilingError):
                fetch.cache_path(self.cache,url)

    def test_online_driver_with_mock_transport_and_cache_replay(self):
        new_cache = self.root/"online-cache"
        source = fetch.Sources("Offline Fixture qa@example.invalid",new_cache)
        calls=[]
        def serve(request,timeout):
            self.assertEqual(request.get_header("User-agent"),source.identity)
            self.assertEqual(timeout,fetch.SOCKET_TIMEOUT)
            calls.append(request.full_url)
            return Response(fetch.cache_path(self.cache,request.full_url).read_bytes())
        with patch.object(source.opener,"open",side_effect=serve), patch.object(fetch.time,"sleep") as sleeps:
            pack=fetch.make_package([TICKER],source)
            self.assertFalse(pack["errors"])
            self.assertEqual(len(calls),4)
            self.assertTrue(any(call.args[0]>0 for call in sleeps.call_args_list))
            repeat=fetch.make_package([TICKER],source)
            self.assertEqual(repeat,pack)
            self.assertEqual(len(calls),6)  # metadata refreshed, two original documents reused
        self.assertEqual(fetch.make_package([TICKER],fetch.Sources(None,new_cache,offline=True)),pack)

    def test_online_errors_stop_retries_and_never_cache_denial(self):
        cache = self.root/"denial-cache"
        client = fetch.Sources("Offline Fixture qa@example.invalid",cache)
        with patch.object(client.opener,"open",return_value=Response(b"<html>Request Rate Threshold Exceeded</html>")):
            with self.assertRaisesRegex(fetch.FilingError,"access notice"):
                client.read(document_url(ANNUAL),1000,fetch.extract_text)
            self.assertFalse(fetch.cache_path(cache,document_url(ANNUAL)).exists())
        error = HTTPError(fetch.TICKERS_URL,429,"rate limited",{},None)
        with patch.object(client.opener,"open",side_effect=error) as opens, patch.object(fetch.time,"sleep"):
            for _ in range(2):
                with self.assertRaisesRegex(fetch.FilingError,"access paused"):
                    client.json(fetch.TICKERS_URL)
            self.assertEqual(opens.call_count,1)

    def test_oversized_encoded_package_is_partial_not_silent(self):
        package = fetch.make_package([TICKER],self.client)
        package["filings"][1]["text"] = "😀"*500
        with patch.object(fetch,"MAX_PACKAGE",1100):
            encoded = fetch.encode_package(package)
        self.assertLessEqual(len(encoded),1100)
        limited = json.loads(encoded)
        self.assertEqual(len(limited["filings"]),1)
        self.assertEqual(limited["errors"][0]["form"],"10-Q")


if __name__=="__main__":
    unittest.main()
