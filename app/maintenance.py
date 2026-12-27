"""Offline recovery to a NEW path, online SQLite snapshots and aggregate reporting."""

import argparse
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import tempfile


def snapshot(source: Path, destination: Path) -> None:
    """Atomically publish a verified copy, never replace an existing database."""
    source = source.resolve(strict=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        staged = Path(tmp) / "snapshot.db"
        with (closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as live,
              closing(sqlite3.connect(staged)) as copy):
            live.backup(copy, pages=256)
            copy.execute("PRAGMA journal_mode=DELETE")
            if copy.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise ValueError("SQLite integrity check failed")
            for table in ("users", "scans"):
                copy.execute(f"SELECT 1 FROM {table} LIMIT 1")
        staged.chmod(0o600)
        os.link(staged, destination)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["backup", "restore", "counts"])
    parser.add_argument("--database", type=Path, default=os.getenv("DATABASE_PATH", "./data/aiseo.db"))
    parser.add_argument("--file", type=Path)
    args = parser.parse_args()
    if args.action == "counts":
        with closing(sqlite3.connect(args.database.resolve(strict=True).as_uri() + "?mode=ro", uri=True)) as db:
            for row in db.execute("SELECT day,event,total FROM daily_counts ORDER BY day DESC,event"):
                print(*row, sep=",")
    elif not args.file:
        parser.error("--file is required")
    elif args.action == "backup":
        snapshot(args.database, args.file)
    else:
        snapshot(args.file, args.database)


if __name__ == "__main__":
    main()
