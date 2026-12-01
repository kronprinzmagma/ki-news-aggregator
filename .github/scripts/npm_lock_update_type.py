"""Bestimmt den höchsten Update-Typ zwischen main und dem PR-Stand eines npm-Lockfiles.

Aufruf (im Merge-Commit eines PR-Laufs, HEAD^1 ist main):
    python3 npm_lock_update_type.py <package-lock.json> [<weiteres package-lock.json> ...]
Ausgabe (stdout): eine Zeile `update-type=<major|minor-patch|none>`, die geänderten
Pakete auf stderr.

Warum nicht dependabot/fetch-metadata: für gruppierte PRs liefert es
`update-type: null`. Gezählt wird jedes Paket im Lock, auch transitive. Major heisst:
an einem Installationspfad ändert sich die erste Versionskomponente, oder für ein
bisher schon vorhandenes Paket kommt eine neue erste Komponente dazu. So fällt auch
eine verschachtelte Kopie auf, deren Sprung die höchste Version nicht ändert.
Ganz neue Pakete zählen nicht als Sprung.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path


def _major(version: str) -> str:
    """Erste numerische Komponente, wie bei Dependabot (auch bei 0.x).

    Unbekanntes Schema: die ganze Version, damit jede Änderung als Major gilt.
    """
    m = re.match(r"\d+", version)
    return m.group() if m else version


def load_packages(text: str) -> dict[str, tuple[str, str]]:
    """Installationspfad -> (Paketname, Version) aus `packages` (lockfileVersion 2/3)."""
    return {
        key: (key.rsplit("node_modules/", 1)[1], meta["version"])
        for key, meta in json.loads(text)["packages"].items()
        if "node_modules/" in key and "version" in meta
    }


def _by_name(packages: dict[str, tuple[str, str]]) -> dict[str, set[str]]:
    versions: dict[str, set[str]] = {}
    for name, version in packages.values():
        versions.setdefault(name, set()).add(version)
    return versions


def classify(old_text: str, new_text: str) -> tuple[str, list[str]]:
    old, new = load_packages(old_text), load_packages(new_text)
    old_names, new_names = _by_name(old), _by_name(new)
    changes: list[str] = []
    major = False
    for name in sorted(old_names.keys() & new_names.keys()):
        before, after = old_names[name], new_names[name]
        new_major = {_major(v) for v in after} - {_major(v) for v in before}
        path_jump = any(
            old[path][0] == name and _major(old[path][1]) != _major(new[path][1])
            for path in old.keys() & new.keys()
        )
        bump = bool(new_major) or path_jump
        if before == after and not bump:
            continue
        major |= bump
        changes.append(
            f"{name} {', '.join(sorted(before))} -> {', '.join(sorted(after))}"
            f"{' (major)' if bump else ''}"
        )
    if major:
        return "major", changes
    return ("minor-patch" if changes else "none"), changes


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print(__doc__, file=sys.stderr)
        return 2
    typen: list[str] = []
    for pfad in argv[1:]:
        try:
            alt = subprocess.run(["git", "show", f"HEAD^1:{pfad}"], capture_output=True,
                                 text=True, check=True).stdout
        except subprocess.CalledProcessError:
            continue  # Lockfile neu angelegt: kein Vergleich möglich
        typ, changes = classify(alt, Path(pfad).read_text())
        typen.append(typ)
        for line in changes:
            print(f"{pfad}: {line}", file=sys.stderr)
    if "major" in typen:
        print("update-type=major")
    elif "minor-patch" in typen:
        print("update-type=minor-patch")
    else:
        print("update-type=none")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
