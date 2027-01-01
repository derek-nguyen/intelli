"""Exercise a candidate on a temporary, loopback-only Docker Compose project."""

import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tarfile
from tempfile import TemporaryDirectory
import uuid

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from test_hosted import FILES, MARKERS


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def output(*args, **kwargs):
    return subprocess.check_output(args, text=True, **kwargs).strip()


def image(directory, tag, dockerfile):
    run("docker", "build", "--network", "none", "--provenance=false", "-t", tag,
        "-f", dockerfile, directory)
    return output("docker", "image", "inspect", "--format", "{{.Id}}", tag)


def scan_image(candidate, archive):
    run("docker", "image", "save", "-o", archive, candidate)
    with tarfile.open(archive) as package:
        manifest, = json.load(package.extractfile("manifest.json"))
        for name in manifest["Layers"]:
            with tarfile.open(fileobj=package.extractfile(name), mode="r|*") as layer:
                for item in layer:
                    content = item.name.encode() + item.linkname.encode()
                    if item.isfile():
                        content += layer.extractfile(item).read()
                    if any(marker in content for marker in MARKERS):
                        raise ValueError("Excluded input in image layer")
        config = package.extractfile(manifest["Config"]).read()
        if any(marker in config for marker in MARKERS):
            raise ValueError("Excluded input in image configuration")


def main():
    os.chdir(ROOT)
    project = "intelli-check-" + uuid.uuid4().hex[:12]
    version = output("git", "rev-parse", "HEAD")
    if output("git", "status", "--porcelain"):
        version += "-local-" + project[-12:]
    receipt = ROOT / "dist" / "tested-image.txt"
    receipt.unlink(missing_ok=True)
    run(sys.executable, "-m", "unittest", "test_filing_fetch", "test_hosted")
    for suite in ["intake", "ownership", "ontology"]:
        run("node", "tests/" + suite + ".ts")
    run("npm", "run", "test:browser")
    run(sys.executable, "scripts/build.py", "--hosted", "--version", version)
    web = ROOT / "dist/hosted"
    if {f.name for f in web.iterdir()} != FILES or any(
        marker in f.read_bytes() for f in web.iterdir() for marker in MARKERS
    ):
        raise ValueError("Unapproved hosted files")
    with TemporaryDirectory() as temp:
        work = Path(temp)
        candidate = image(web, "intelli-sample:" + version, ROOT / "deploy/Dockerfile")
        scan_image(candidate, work / "image.tar")
        # Simulate a partial release that passes the service health probe but loses its index.
        bad = work / "broken"
        shutil.copytree(web, bad)
        (bad / "index.html").unlink()
        (bad / "version.txt").write_text("broken\n")
        dockerfile = work / "Dockerfile"
        dockerfile.write_text((ROOT / "deploy/Dockerfile").read_text().replace("COPY index.html ", "COPY "))
        tag = project + ":broken"
        broken = image(bad, tag, dockerfile)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = str(sock.getsockname()[1])
        # A throwaway web-only fixture for destructive sample rollback tests.
        fixture = work / "sample.json"
        fixture.write_text(json.dumps({"services": {"web": {
            "image": "${INTELLI_IMAGE:?Missing candidate}", "pull_policy": "never",
            "read_only": True, "cap_drop": ["ALL"], "security_opt": ["no-new-privileges:true"],
            "ports": [f"127.0.0.1:{port}:8080"],
            "healthcheck": {"test": ["CMD", "wget", "-q", "-O", "/dev/null",
                                     "http://127.0.0.1:8080/today.html"],
                            "interval": "5s", "timeout": "3s", "retries": 5},
        }}}))
        env = dict(os.environ, COMPOSE_FILE=str(fixture), COMPOSE_PROJECT_NAME=project,
                   INTELLI_PORT=port, INTELLI_IMAGE=candidate)
        try:
            run("docker", "compose", "config", "--quiet", env=env)
            run("docker", "compose", "up", "-d", "--wait", "--wait-timeout", "40", env=env)
            address = output("docker", "compose", "port", "web", "8080", env=env)
            if address != "127.0.0.1:" + port:
                raise ValueError("Unexpected listener")
            trial = work / "trial.txt"
            trial.write_text(candidate + "\n")
            run("node", "tests/hosted.ts", "http://" + address, version, broken, trial, env=env)
        finally:
            run("docker", "compose", "down", env=env)
            run("docker", "image", "rm", tag)
    receipt.write_text(candidate + "\n")
    print("Passed release checks", version, candidate)


if __name__ == "__main__":
    main()
