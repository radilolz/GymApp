"""Publish an update.

Stamps sw.js with a content hash of the app shell, then commits and pushes.
The hash is what makes phones pick the update up: a changed service-worker file
is the browser's signal to re-download everything and swap the cache.

    python tools/release.py "shorter rest timer"
    python tools/release.py --dry-run     # show the version change only
    python tools/release.py --stamp       # write the version, leave git alone
"""

import hashlib
import io
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SW = ROOT / "sw.js"
VERSION_RE = re.compile(r"^const CACHE_VERSION = '([^']*)';$", re.MULTILINE)

# Everything the browser actually loads. Keep in step with SHELL in sw.js.
HASHED = ["index.html", "manifest.webmanifest", "css", "js", "data", "icons"]


def shell_files():
    for name in HASHED:
        path = ROOT / name
        if path.is_file():
            yield path
        else:
            yield from sorted(p for p in path.rglob("*") if p.is_file())


def shell_hash():
    digest = hashlib.sha256()
    for path in sorted(shell_files()):
        digest.update(path.relative_to(ROOT).as_posix().encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()[:10]


def git(*args, check=True):
    return subprocess.run(["git", *args], cwd=ROOT, check=check, capture_output=True, text=True)


def main():
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry_run = "--dry-run" in flags
    stamp_only = "--stamp" in flags
    message = args[0] if args else "update"

    source = SW.read_text(encoding="utf-8")
    current = VERSION_RE.search(source)
    if not current:
        sys.exit("Could not find CACHE_VERSION in sw.js")

    version = f"gymapp-{shell_hash()}"
    if version == current.group(1):
        print(f"App shell unchanged ({version}).")
    else:
        print(f"{current.group(1)} -> {version}")
        if not dry_run:
            io.open(SW, "w", encoding="utf-8", newline="\n").write(
                VERSION_RE.sub(f"const CACHE_VERSION = '{version}';", source, count=1)
            )

    if dry_run or stamp_only:
        return

    if not git("status", "--porcelain", check=False).stdout.strip():
        print("Nothing to commit.")
        return

    git("add", "-A")
    git("commit", "-m", message)
    push = git("push", check=False)
    if push.returncode != 0:
        sys.exit(push.stderr or "git push failed - is a remote configured?")
    print(f"Pushed: {message}")
    print("Your phone picks it up the next time you open the app (twice if it was offline).")


if __name__ == "__main__":
    main()
