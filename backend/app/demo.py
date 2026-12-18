"""Demo mode for the hosted version (phase 8).

On the server, the setting SPENDLENS_DEMO=1 makes the backend use its own database file
(in the temp folder, never backend/spendlens.db) and fill it with made-up data every time
the server starts: the October to December 2026 sample statements and six budgets.
Whatever visitors change is gone after the next restart.

On the laptop the setting is not there, so nothing in this file runs.
"""

import os
import tempfile
from pathlib import Path

from app import db, importer

DEMO_DB = Path(tempfile.gettempdir()) / "spendlens-demo.db"

# The made-up statements that the tests use too (no real bank data in them).
SAMPLE_FILES = sorted((Path(__file__).resolve().parents[1] / "tests" / "fixtures").glob("statement_2026-*.csv"))

# Monthly budgets in euros, set for the first month; they carry over to the later months.
BUDGETS = {"Groceries": 350, "Rent": 850, "Transport": 150, "Eating out": 80, "Leisure": 80, "Health": 50}
BUDGET_MONTH = "2026-10"


def enabled() -> bool:
    """True when the server runs in demo mode (setting SPENDLENS_DEMO=1)."""
    return os.environ.get("SPENDLENS_DEMO", "").strip() == "1"


def fill() -> None:
    """Start the current database from scratch and put the demo data in."""
    Path(db.DB_PATH).unlink(missing_ok=True)
    conn = db.connect()  # creates the tables and categories in the new file
    try:
        for sample in SAMPLE_FILES:
            # use_ai=False: filling the demo must never use the Gemini quota.
            importer.import_csv(conn, sample.read_bytes(), use_ai=False)
        ids = {c.name: c.id for c in db.list_categories(conn)}
        for name, euros in BUDGETS.items():
            db.set_budget(conn, BUDGET_MONTH, ids[name], euros * 100)
    finally:
        conn.close()


def start_if_enabled() -> None:
    """Called once when the server starts: switch to the demo database and fill it."""
    if not enabled():
        return
    db.DB_PATH = DEMO_DB
    fill()
