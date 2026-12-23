#!/usr/bin/env python3
"""Create or verify an archive of the local Daybook data directory."""

import argparse
from datetime import datetime, timezone
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import sys
import tarfile
import tempfile


ARCHIVE = re.compile(r"daybook-\d{8}T\d{12}Z\.tar\.gz")
RUNTIME = {".data-lock.sqlite", ".data-lock.sqlite-journal",
           ".data-lock.sqlite-shm", ".data-lock.sqlite-wal"}


def digest(stream):
    sha = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        sha.update(block)
    return sha.hexdigest()


def runtime(name):
    return name in RUNTIME or name.endswith(".tmp")


def paths(source):
    for path in sorted(source.rglob("*")):
        if runtime(path.name):
            continue
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            raise ValueError("unexpected link or special file in Daybook data")
        if path.is_file():
            yield path


def inventory(source):
    files = {}
    for path in paths(source):
        with path.open("rb") as stream:
            files[path.relative_to(source).as_posix()] = digest(stream)
    return files


def archive_name(name):
    parts = PurePosixPath(name).parts
    if len(parts) < 2 or parts[0] != "data" or ".." in parts:
        raise ValueError("invalid archive path")
    if "/".join(parts) != name:
        raise ValueError("noncanonical archive path")
    return "/".join(parts[1:])


def pack(archive, source, files):
    manifest = json.dumps(files, ensure_ascii=True, sort_keys=True).encode()
    with tarfile.open(archive, "w:gz") as tar:
        info = tarfile.TarInfo("manifest.json")
        info.size = len(manifest)
        info.mode = 0o600
        tar.addfile(info, io.BytesIO(manifest))
        for name in files:
            tar.add(source / name, arcname="data/" + name, recursive=False)


def verify(archive):
    expected = None
    actual = {}
    with tarfile.open(archive, "r:gz") as tar:
        for member in tar:
            if not member.isfile():
                raise ValueError("unexpected archive member type")
            with tar.extractfile(member) as stream:
                if member.name == "manifest.json" and expected is None:
                    expected = json.load(stream)
                    continue
                name = archive_name(member.name)
                if name in actual:
                    raise ValueError("duplicate archive member")
                actual[name] = digest(stream)
    if not actual or expected != actual:
        raise ValueError("archive contents do not match the manifest")
    return actual


def private_dir(destination):
    destination.mkdir(mode=0o700, parents=True, exist_ok=True)
    info = destination.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.geteuid():
        raise ValueError("backup directory must be owned by the current user")
    if stat.S_IMODE(info.st_mode) != 0o700:
        raise ValueError("backup directory mode must be 0700")


def sync_dir(directory):
    fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def retain(destination, keep):
    archives = sorted(path for path in destination.iterdir()
                      if ARCHIVE.fullmatch(path.name) and path.is_file() and not path.is_symlink())
    for path in archives[:-keep]:
        path.unlink()
    sync_dir(destination)


def publish(source, destination):
    files = inventory(source)
    if not files:
        raise ValueError("Daybook data is empty")
    name = datetime.now(timezone.utc).strftime("daybook-%Y%m%dT%H%M%S%fZ.tar.gz")
    result = destination / name
    with tempfile.NamedTemporaryFile(dir=destination, prefix=".pending-") as temporary:
        pack(temporary.name, source, files)
        if files != verify(temporary.name) or files != inventory(source):
            raise ValueError("Daybook data changed during backup, retry later")
        os.fsync(temporary.fileno())
        os.link(temporary.name, result)
        sync_dir(destination)
    return result


def create(source, destination, keep):
    if keep < 1 or not source.is_dir() or source.is_symlink():
        raise ValueError("expected a data directory and a positive retention count")
    if source.resolve() == destination.resolve() or source.resolve() in destination.resolve().parents:
        raise ValueError("backup directory must be outside Daybook data")
    private_dir(destination)
    with (destination / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        result = publish(source, destination)
        retain(destination, keep)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    backup = commands.add_parser("create")
    backup.add_argument("source", type=Path)
    backup.add_argument("destination", type=Path)
    backup.add_argument("--keep", type=int, default=30)
    check = commands.add_parser("verify")
    check.add_argument("archive", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        if args.command == "create":
            print(create(args.source, args.destination, args.keep))
        else:
            print(f"Verified {len(verify(args.archive))} files")
    except (OSError, tarfile.TarError, ValueError, EOFError) as error:
        print(f"Daybook backup failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
