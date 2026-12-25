"""Save one example scan so the accessibility check can open a public scorecard page.

Used by CI (and locally) against a throwaway database:

    DATABASE_PATH=/tmp/a11y.db uv run python scripts/seed_a11y_fixture.py

Prints the scan id. Never point DATABASE_PATH at a real database.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.repositories import SQLiteScanRepository  # noqa: E402
from app.services.graph import build_kova_sandbox_report  # noqa: E402

SCAN_ID = "a11y-scorecard"


def main() -> None:
    db_path = os.environ.get("DATABASE_PATH")
    if not db_path:
        sys.exit("Set DATABASE_PATH to a throwaway database file.")
    report = build_kova_sandbox_report().model_copy(update={"id": SCAN_ID})
    repo = SQLiteScanRepository(db_path)
    repo.save(report)
    repo.set_scan_public(SCAN_ID)
    print(SCAN_ID)


if __name__ == "__main__":
    main()
