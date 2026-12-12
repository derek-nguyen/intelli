#!/usr/bin/env python3
"""Fetch original SEC 10-K/10-Q filings as visible paragraph text for Filing desk.

Online:   python3 filing_fetch.py COCO ZVIA -o filings.json --cache-dir sec-cache
Replay:   python3 filing_fetch.py COCO ZVIA -o replay.json --cache-dir sec-cache --offline
Online requests require SEC_USER_AGENT or --user-agent with your own organization
and real contact email. The SEC uses these to identify automated requests.

Source documentation:
https://www.sec.gov/search-filings/edgar-application-programming-interfaces
https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data
"""

import argparse
import datetime
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"
SUBMISSIONS = "https://data.sec.gov/submissions/"
ARCHIVES = "https://www.sec.gov/Archives/edgar/data/"
FORMS = ("10-K", "10-Q")
MAX_TICKERS = 8
MAX_METADATA = 8 * 1024 * 1024
MAX_DOCUMENT = 32 * 1024 * 1024
MAX_TEXT = 1_000_000
MAX_PACKAGE = 16 * 1024 * 1024
MAX_HISTORY_FILES = 12
INTERVAL = 0.25
SOCKET_TIMEOUT = 12
REQUEST_TIMEOUT = 35
ACCESSION = re.compile(r"[0-9]{10}-[0-9]{2}-[0-9]{6}")
FILENAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,235}\.html?", re.I)
HISTORY_FILE = re.compile(r"CIK[0-9]{10}-submissions-[0-9]{3,6}\.json")


class FilingError(Exception):
    """A bounded source error safe to report in the import package."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise FilingError(f"SEC returned a redirect ({code}); requested source was not retrieved")


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
        tmp = Path(output.name)
        try:
            output.write(data)
            output.flush()
            output.close()
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)


def read_bounded(stream, limit, deadline=None):
    size = 0
    chunks = []
    read = getattr(stream, "read1", stream.read)
    while True:
        if deadline is not None and time.monotonic() >= deadline:
            raise FilingError("SEC response exceeded the time limit")
        chunk = read(min(65536, limit + 1 - size))
        if not chunk:
            return b"".join(chunks)
        size += len(chunk)
        if size > limit:
            raise FilingError(f"source exceeded the {limit:,}-byte limit")
        chunks.append(chunk)


def cache_path(root, url):
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or parsed.netloc not in ("www.sec.gov", "data.sec.gov")
            or parsed.query or parsed.fragment or ".." in parsed.path.split("/")
            or not re.fullmatch(r"/[A-Za-z0-9_./-]+", parsed.path)):
        raise FilingError("invalid SEC source URL")
    return root / parsed.netloc / parsed.path.lstrip("/")


def validate_identity(value):
    if not value or not re.fullmatch(r"[\x20-\x7e]{5,240}", value):
        return False
    return bool(re.search(r"\S.*\s+[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", value.strip()))


class Sources:
    def __init__(self, identity, cache=None, offline=False):
        self.identity = identity
        self.cache = cache
        self.offline = offline
        self.opener = build_opener(NoRedirect())
        self.next_request = 0
        self.access_error = None

    def read(self, url, limit, decode):
        path = cache_path(self.cache or Path("."), url)
        if self.offline or (self.cache and url.startswith(ARCHIVES) and path.is_file()):
            if not path.is_file():
                raise FilingError("source missing from the offline cache")
            with path.open("rb") as source:
                try:
                    return decode(read_bounded(source, limit))
                except FilingError:
                    if self.offline:
                        raise
        if self.access_error:
            raise FilingError(self.access_error)
        time.sleep(max(0.0, self.next_request - time.monotonic()))
        self.next_request = time.monotonic() + INTERVAL
        deadline = time.monotonic() + REQUEST_TIMEOUT
        request = Request(url, headers={"User-Agent": self.identity, "Accept-Encoding": "identity"})
        try:
            with self.opener.open(request, timeout=SOCKET_TIMEOUT) as response:
                if response.getcode() != 200:
                    raise FilingError(f"unexpected SEC status {response.getcode()}")
                if response.headers.get("Content-Encoding", "identity").lower() != "identity":
                    raise FilingError("unexpected compressed response; original size could not be bounded")
                if response.headers.get("Content-Length", "").isdigit() and int(response.headers["Content-Length"]) > limit:
                    raise FilingError(f"source exceeded the {limit:,}-byte limit")
                data = read_bounded(response, limit, deadline)
        except HTTPError as exc:
            if exc.code in (403, 429):
                self.access_error = f"SEC access paused after HTTP {exc.code}; check declared contact or retry later"
            raise FilingError(self.access_error or f"SEC returned HTTP {exc.code}") from exc
        except (URLError, OSError) as exc:
            raise FilingError(f"SEC request failed ({type(exc).__name__})") from exc
        result = decode(data)
        if self.cache:
            atomic_write(path, data)
        return result

    def json(self, url):
        def decode(data):
            try:
                result = json.loads(data)
            except (UnicodeError, ValueError) as exc:
                raise FilingError("SEC source could not be read as JSON") from exc
            if not isinstance(result, dict):
                raise FilingError("SEC metadata must be an object")
            return result
        return self.read(url, MAX_METADATA, decode)


class FilingText(HTMLParser):
    blocks = set("address article aside blockquote br caption dd div dl dt fieldset figcaption footer h1 h2 h3 h4 h5 h6 header hr li main ol p pre section table tr ul".split())
    skip = set("head script style noscript template svg ix:header ix:hidden ix:references ix:resources".split())
    voids = set("area base br col embed hr img input link meta param source track wbr".split())

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hidden_tag = None
        self.hidden_depth = 0
        self.parts = []
        self.paragraphs = []
        self.length = 0
        self.html_document = False

    def flush(self):
        if self.parts:
            paragraph = " ".join("".join(self.parts).split())
            self.parts.clear()
            if paragraph:
                self.length += len(paragraph) + (2 if self.paragraphs else 0)
                if self.length > MAX_TEXT:
                    raise FilingError(f"extracted text exceeded {MAX_TEXT:,} characters")
                self.paragraphs.append(paragraph)

    def handle_starttag(self, tag, attrs):
        if self.hidden_tag:
            if tag == self.hidden_tag:
                self.hidden_depth += 1
            return
        if tag in ("html", "body"):
            self.html_document = True
        fields = dict(attrs)
        style = fields.get("style") or ""
        hidden = (tag in self.skip or "hidden" in fields or (fields.get("aria-hidden") or "").lower() == "true"
                  or re.search(r"(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b",style,re.I))
        if hidden:
            if tag not in self.voids:
                self.hidden_tag = tag
                self.hidden_depth = 1
            return
        if tag in self.blocks:
            self.flush()
        elif tag in ("td","th"):
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if self.hidden_tag:
            if tag == self.hidden_tag:
                self.hidden_depth -= 1
                if not self.hidden_depth:
                    self.hidden_tag = None
            return
        if tag in self.blocks:
            self.flush()
        elif tag in ("td","th"):
            self.parts.append(" ")

    def handle_data(self, data):
        if not self.hidden_tag:
            self.parts.append(data)


def extract_text(data):
    try:
        html = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        html = data.decode("cp1252", errors="replace")
    parser = FilingText()
    parser.feed(html)
    parser.close()
    parser.flush()
    text = "\n\n".join(parser.paragraphs)
    if not text or not parser.html_document:
        raise FilingError("primary document did not contain visible filing HTML")
    if re.search(r"your request originates from an undeclared automated tool|request rate threshold exceeded", text[:2500], re.I):
        raise FilingError("SEC returned an access notice instead of the primary document")
    return text


def iso_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        return False
    try:
        datetime.date.fromisoformat(value)
        return True
    except ValueError:
        return False


def latest_rows(columns, wanted):
    names = ("form","filingDate","reportDate","accessionNumber","primaryDocument")
    if not isinstance(columns, dict) or any(not isinstance(columns.get(k), list) for k in names):
        raise FilingError("filing history is missing required SEC columns")
    if len({len(columns[k]) for k in names}) != 1:
        raise FilingError("filing history has inconsistent column lengths")
    result = {}
    for values in zip(*(columns[k] for k in names)):
        form, filed, _, accession, _ = values
        if not isinstance(form,str) or form not in wanted:
            continue
        if not iso_date(filed) or not isinstance(accession, str) or not ACCESSION.fullmatch(accession):
            raise FilingError("filing history has an invalid filing date or accession")
        key = (filed, accession)
        if form not in result or key > result[form][0]:
            result[form] = (key, dict(zip(names,values)))
    return {form:row for form,(_,row) in result.items()}


def history_rows(sources, cik):
    padded = f"CIK{cik:010d}"
    data = sources.json(SUBMISSIONS + padded + ".json")
    name = data.get("name")
    try:
        matching_cik = int(data.get("cik")) == cik
    except (TypeError,ValueError):
        matching_cik = False
    if not matching_cik or not isinstance(name,str) or not name.strip() or len(name)>300:
        raise FilingError("issuer identity does not match its SEC submissions record")
    history = data.get("filings")
    if not isinstance(history, dict):
        raise FilingError("issuer is missing SEC filings history")
    rows = latest_rows(history.get("recent"),set(FORMS))
    errors = {}
    archives = history.get("files", [])
    if not isinstance(archives,list):
        archives = []
    archives = [f for f in archives if isinstance(f,dict)]
    archives.sort(key=lambda f:str(f.get("filingTo","")),reverse=True)
    for item in archives[:MAX_HISTORY_FILES]:
        missing = set(FORMS) - rows.keys()
        if not missing:
            break
        filename = item.get("name")
        try:
            if not isinstance(filename,str) or not HISTORY_FILE.fullmatch(filename) or not filename.startswith(padded+"-"):
                raise FilingError("invalid SEC historical submissions filename")
            rows.update(latest_rows(sources.json(SUBMISSIONS+filename),missing))
        except (FilingError,OSError) as exc:
            # Older pages cannot establish latest once a required newer page was unreadable.
            errors.update({form:f"historical filing search incomplete: {exc}" for form in missing})
            break
    for form in set(FORMS) - rows.keys() - errors.keys():
        errors[form] = "historical scan limit reached" if len(archives)>MAX_HISTORY_FILES else "no original filing of this form in the available SEC history"
    return name, rows, errors


def fetch_record(sources, ticker, company, cik, row):
    period = row["reportDate"]
    accession = row["accessionNumber"]
    filename = row["primaryDocument"]
    if not iso_date(period):
        raise FilingError("latest filing has no valid reporting-period date")
    if not isinstance(filename,str) or not FILENAME.fullmatch(filename):
        raise FilingError("latest original filing does not have a supported HTML primary document")
    url = f"{ARCHIVES}{cik}/{accession.replace('-','')}/{filename}"
    text = sources.read(url, MAX_DOCUMENT, extract_text)
    return {"ticker":ticker, "company":company, "form":row["form"], "period":period,
            "filed":row["filingDate"], "accession":accession, "url":url, "text":text}


def make_package(tickers, sources):
    result = {"format":"filing-desk-sources-v1","filings":[],"errors":[]}
    errors = result["errors"]
    try:
        ticker_data = sources.json(TICKERS_URL)
        lookup = {
            item["ticker"].upper():int(item["cik_str"]) for item in ticker_data.values()
            if isinstance(item,dict) and isinstance(item.get("ticker"),str)
            and re.fullmatch(r"[0-9]{1,10}",str(item.get("cik_str",""))) and int(item["cik_str"])>0
        }
        if not lookup:
            raise FilingError("SEC ticker map contained no valid issuers")
    except (FilingError,OSError) as exc:
        errors.extend({"ticker":t,"message":str(exc)} for t in tickers)
        return result
    seen_ciks, seen_accessions = set(), set()
    for ticker in tickers:
        cik = lookup.get(ticker)
        if not cik:
            errors.append({"ticker":ticker,"message":"ticker not found in the SEC company map"})
            continue
        if cik in seen_ciks:
            continue
        seen_ciks.add(cik)
        try:
            company, rows, missing = history_rows(sources,cik)
        except (FilingError,OSError) as exc:
            errors.append({"ticker":ticker,"message":str(exc)})
            continue
        for form in FORMS:
            try:
                if form in missing:
                    raise FilingError(missing[form])
                row = rows[form]
                if row["accessionNumber"] in seen_accessions:
                    continue
                record = fetch_record(sources,ticker,company,cik,row)
                seen_accessions.add(record["accession"])
                result["filings"].append(record)
            except (FilingError,OSError) as exc:
                errors.append({"ticker":ticker,"form":form,"message":str(exc)})
    return result


def encode_package(package):
    while True:
        data = (json.dumps(package,ensure_ascii=False,separators=(",",":"))+"\n").encode()
        if len(data) <= MAX_PACKAGE:
            return data
        record = package["filings"].pop()
        package["errors"].append({"ticker":record["ticker"],"form":record["form"],"message":"filing excluded to keep the package within 16 MiB; fetch the ticker separately"})


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("tickers",nargs="+",help="one to eight US issuer tickers, e.g. COCO ZVIA")
    parser.add_argument("-o","--output",type=Path,help="JSON file (default: stdout)")
    parser.add_argument("--cache-dir",type=Path,help="cache original SEC responses; online metadata is always refreshed")
    parser.add_argument("--offline",action="store_true",help="read only from the supplied cache, with no network requests")
    parser.add_argument("--user-agent",default=os.getenv("SEC_USER_AGENT"),help="organization and real contact email declared to SEC (or SEC_USER_AGENT)")
    args = parser.parse_args(argv)
    tickers = list(dict.fromkeys(t.strip().upper().replace(".","-") for t in args.tickers))
    if len(tickers)>MAX_TICKERS or any(not re.fullmatch(r"[A-Z0-9][A-Z0-9-]{0,11}",t) for t in tickers):
        parser.error("supply one to eight distinct ticker symbols (letters, numbers, dots or hyphens)")
    if args.offline and not args.cache_dir:
        parser.error("--offline requires --cache-dir")
    if not args.offline and not validate_identity(args.user_agent):
        parser.error("supply your organization and real contact email using --user-agent or SEC_USER_AGENT")
    sources = Sources(args.user_agent,args.cache_dir,args.offline)
    result = make_package(tickers,sources)
    data = encode_package(result)
    if args.output:
        atomic_write(args.output,data)
    else:
        sys.stdout.buffer.write(data)
    print(f"{len(result['filings'])} filing(s) of extracted visible text, {len(result['errors'])} source error(s).",file=sys.stderr)
    for issue in result["errors"]:
        print(" ".join([issue["ticker"],issue.get("form",""),issue["message"]]).strip(),file=sys.stderr)
    return 1 if result["errors"] else 0


if __name__=="__main__":
    raise SystemExit(main())
