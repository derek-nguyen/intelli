#!/usr/bin/env python3
"""Build the offline tools or a separate sample-only web root."""

import argparse
from base64 import b64encode
import json
from pathlib import Path
import re
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
FILING = Path("ui/filing")
STYLES = ("core", "evidence", "catalog", "ownership", "intake")


def source(filename):
    return (SRC / filename).read_text(encoding="utf-8")


def insert(template, marker, content):
    if template.count(marker) != 1:
        raise ValueError(f"Expected exactly one {marker} in the template")
    return template.replace(marker, content)


def inline_theme():
    """Keep the sample pages and embedded filing desk self-contained."""
    css = source("theme.css")
    for font in ("plus-jakarta-sans", "fira-code"):
        path = f"fonts/{font}.woff2"
        data = b64encode((SRC / path).read_bytes()).decode("ascii")
        css = insert(css, "./" + path, "data:font/woff2;base64," + data)
    return "/*! " + source("fonts/OFL.txt") + "*/\n" + css


def workspace(title, script, theme, snapshots=None):
    template = insert(source("workspace.html"), "<!-- TITLE -->", title)
    template = insert(template, "/* STYLES */", theme + source("design-system.css"))
    data = f'<script type="application/json" id="snapshots">{snapshots}</script>' if snapshots else ""
    template = insert(template, "<!-- SNAPSHOTS -->", data)
    return insert(template, "/* SCRIPTS */", script.replace("</script", r"<\/script"))


def build(hosted=False, version="development"):
    if not re.fullmatch(r"[a-zA-Z0-9._-]{1,64}", version):
        raise ValueError("Invalid release identifier")
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    output = ROOT
    if hosted:
        output = dist / "hosted"
        if output.exists():
            shutil.rmtree(output)
        output.mkdir()

    catalog = SRC / FILING / ("sample-catalog.ts" if hosted else "catalog-data.ts")
    if not catalog.read_text(encoding="utf-8").strip():
        raise ValueError("Missing catalog data")
    bundles = json.loads(subprocess.check_output(["node", ROOT / "scripts/bundle.ts", catalog]))
    theme = inline_theme()
    filing_theme = insert(theme, ":root", "#filing-inbox, html[data-filing-standalone]")
    styles = filing_theme + source(FILING / "base.css") + "\n".join(source(FILING / f"{name}.css") for name in STYLES)
    fragment = insert(source(FILING / "app.html"), "/* STYLES */", styles)
    fragment = insert(fragment, "/* SCRIPTS */", bundles["filing"].replace("</script", r"<\/script"))
    standalone = insert(source(FILING / "standalone.html"), "/* STORAGE */", bundles["storage"])
    standalone = insert(standalone, "<!-- APP -->", fragment)
    snapshots = subprocess.check_output(["node", ROOT / "scripts/reviews.ts"], text=True).strip()
    today = workspace("Home", bundles["today"], theme)
    review = workspace("Decision review", bundles["review"], theme, snapshots)
    if hosted:
        standalone = insert(standalone, "<!-- HOME -->", '<a href="./today.html">Home</a>')
        standalone = insert(standalone, "<!-- SAMPLE -->", 'Sample data · ')
        (output / "index.html").write_text(today, encoding="utf-8")
        (output / "version.txt").write_text(version + "\n", encoding="utf-8")
    else:
        guide = insert(source("guide.html"), "/* THEME */", theme)
        guide = insert(guide, "/* SCRIPTS */", bundles["guide"])
        design = ROOT / "doc" / "design"
        design.mkdir(parents=True, exist_ok=True)
        (design / "system.html").write_text(guide, encoding="utf-8")
        (dist / "filing-workbench.html").write_bytes(fragment.encode("utf-8"))
    (output / "review.html").write_text(review, encoding="utf-8")
    (output / "today.html").write_text(today, encoding="utf-8")
    (output / "filing-desk.html").write_bytes(standalone.encode("utf-8"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hosted", action="store_true")
    parser.add_argument("--version", default="development")
    build(**vars(parser.parse_args()))
