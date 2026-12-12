#!/usr/bin/env python3
"""Build the offline filing desk and the inline app from the same sources."""

from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
STYLES = ("core", "evidence", "catalog", "ownership", "intake")
SCRIPTS = ("beverage", "evidence", "catalog", "ownership", "intake", "import", "core")


def source(filename):
    return (SRC / filename).read_text(encoding="utf-8")


def insert(template, marker, content):
    if template.count(marker) != 1:
        raise ValueError(f"Expected exactly one {marker} in the template")
    return template.replace(marker, content)


def main():
    styles = source("base.css") + "\n".join(source(name + ".css") for name in STYLES)
    scripts = "\n".join(source(name + ".js") for name in SCRIPTS)
    fragment = insert(source("app.html"), "/* STYLES */", styles)
    fragment = insert(fragment, "/* SCRIPTS */", scripts)
    standalone = insert(source("standalone.html"), "<!-- APP -->", fragment)

    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    (dist / "filing-workbench.html").write_bytes(fragment.encode("utf-8"))
    (ROOT / "filing-desk.html").write_bytes(standalone.encode("utf-8"))


if __name__ == "__main__":
    main()
