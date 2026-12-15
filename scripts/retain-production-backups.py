import argparse
from contextlib import closing
from datetime import datetime, timedelta
import gzip
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo


ROOT = Path("/var/backups/oryon")
ARCHIVES = tuple(map(Path, (
    "atos/oryon-backup-release.tar.gz",
    "pd/oryon-backup-release.tar.gz",
    "platform-backup.tar.gz",
)))
STAGING = tuple(map(Path, ("atos/release", "pd/release", "platform")))
RUN_NAME = re.compile(r"deploy-[0-9]+-[0-9]+")


def retention(groups, now):
    days, weeks, months = set(), set(), set()
    selected = set()
    for directory, date in sorted(groups.items(), key=lambda pair: pair[1], reverse=True):
        day = date.date()
        year, week, _ = day.isocalendar()
        for key, buckets, limit in (
            (day, days, 7),
            ((year, week), weeks, 4),
            ((day.year, day.month), months, 3),
        ):
            if len(buckets) < limit and key not in buckets:
                buckets.add(key)
                selected.add(directory)
        if date >= now - timedelta(hours=24):
            selected.add(directory)
    return selected


def archive_is_local(archive):
    return archive.is_file() and archive.resolve() == archive and archive.stat().st_size > 0


def verify_sqlite(source, target):
    with target.open("wb") as handle:
        shutil.copyfileobj(source, handle)
    try:
        with closing(sqlite3.connect(target.as_uri() + "?mode=ro&immutable=1", uri=True)) as connection:
            if connection.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise ValueError("SQLite integrity check failed")
    finally:
        target.unlink()


def verify_archive(archive, target, platform=False):
    names = set()
    db_count = 0
    manifest = None
    with gzip.open(archive, "rb") as compressed:
        with tarfile.open(fileobj=compressed, mode="r|") as entries:
            for entry in entries:
                name = entry.name.rstrip("/")
                names.add(name)
                if not entry.isfile():
                    continue
                if platform and name == "platform/manifest.json":
                    manifest = json.load(entries.extractfile(entry))
                is_database = (
                    name.startswith("platform/") and name.endswith((".db", ".sqlite", ".sqlite3"))
                    if platform else name.startswith("release/database/") and name.endswith(".db")
                )
                if is_database:
                    verify_sqlite(entries.extractfile(entry), target)
                    db_count += 1
        # Read through the gzip trailer even when tar has already seen its end marker.
        while compressed.read(1024 * 1024):
            pass
    if platform:
        if not isinstance(manifest, dict):
            raise ValueError("Platform manifest is missing")
        expected = manifest.get("databases") if manifest.get("configured") else 0
        if not isinstance(expected, int) or db_count != expected or (manifest.get("configured") and not expected):
            raise ValueError("Platform database count does not match its manifest")
    elif db_count != 1 or not {"release/manifest.txt", "release/runtime", "release/config"} <= names:
        raise ValueError("ERP backup is missing required contents")
    return db_count


def remove_verified_staging(group):
    for archive, relative in zip(ARCHIVES, STAGING):
        staging = group / relative
        if not staging.is_dir() or staging.resolve() != staging:
            continue
        compared = subprocess.run(
            ["tar", "--compare", "--ignore-zeros", "--quoting-style=literal", "--verbose",
             "-zf", group / archive],
            cwd=staging.parent, capture_output=True, text=True, env={**os.environ, "LC_ALL": "C"},
        )
        root_name = staging.name
        on_disk = {root_name} | {p.relative_to(staging.parent).as_posix() for p in staging.rglob("*")}
        in_archive = {name.rstrip("/") for name in compared.stdout.splitlines()}
        if compared.returncode == 0 and on_disk == in_archive:
            subprocess.run(["find", staging, "-xdev", "-depth", "-delete"], check=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("current")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if not RUN_NAME.fullmatch(args.current) or ROOT.resolve() != ROOT:
        raise ValueError("Unexpected backup path")
    now = datetime.now(ZoneInfo("America/Fortaleza"))
    groups = {}
    for directory in ROOT.iterdir():
        if RUN_NAME.fullmatch(directory.name) and all(archive_is_local(directory / name) for name in ARCHIVES):
            groups[directory] = datetime.fromtimestamp((directory / ARCHIVES[-1]).stat().st_mtime, tz=now.tzinfo)
    current = ROOT / args.current
    if current not in groups:
        raise ValueError("The current off-site backup set is incomplete locally")
    keep = retention(groups, now) | {current}
    expired = set(groups) - keep
    removable = {g for g in expired if not any(os.path.lexists(g / path) for path in STAGING)}
    with TemporaryDirectory(prefix="oryon-restore-") as directory:
        target = Path(directory) / "restore.db"
        for group in sorted(keep):
            for name in ARCHIVES:
                verify_archive(group / name, target, name == ARCHIVES[-1])

    removed = 0
    freed = 0
    if args.apply:
        remove_verified_staging(current)
        for group in sorted(removable):
            archives = [group / name for name in ARCHIVES]
            if not all(map(archive_is_local, archives)):
                raise ValueError("A backup path changed during retention")
            for archive in archives:
                freed += archive.stat().st_size
                archive.unlink()
                removed += 1
    print(f"Verified retained sets: {len(keep)}; expired eligible sets: {len(removable)}; "
          f"expired sets with staging preserved: {len(expired - removable)}; "
          f"archives removed: {removed}; bytes removed: {freed}")


if __name__ == "__main__":
    main()
