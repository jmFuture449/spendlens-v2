"""Test data for the Playwright browser tests, in a throwaway database (never backend/spendlens.db).

Used in two ways:
- e2e_server.py calls fill() once when the test backend starts;
- the browser tests run this file before *each* test (python e2e_data.py), so every test starts
  from the same data, in any order, even when you rerun one test in `npm run e2e-watch`.

The data: the November 2026 sample statement and six budgets. The file name doesn't start with
"test_", so pytest doesn't run it.
"""
import os
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app import db, importer  # noqa: E402

TEST_DB = Path(tempfile.gettempdir()) / "spendlens-e2e.db"
db.DB_PATH = TEST_DB  # from here on, the backend only ever opens the throwaway database
# No AI in the browser tests: never send test data to Gemini, even if a real key is set.
os.environ.pop("GEMINI_API_KEY", None)

# November budgets in euros (the same as the designs on the canvas)
BUDGETS = {"Groceries": 350, "Rent": 850, "Transport": 150, "Eating out": 80, "Leisure": 80, "Health": 50}


def fill() -> None:
    """Empty the expenses and budgets, then put the November data back in."""
    conn = db.connect()  # also creates the tables and categories if the file is new
    conn.execute("DELETE FROM expenses")
    conn.execute("DELETE FROM budgets")
    conn.commit()
    importer.import_csv(conn, (BACKEND / "tests/fixtures/statement_2026-11.csv").read_bytes())
    ids = {c.name: c.id for c in db.list_categories(conn)}
    for name, euros in BUDGETS.items():
        db.set_budget(conn, "2026-11", ids[name], euros * 100)
    conn.close()


if __name__ == "__main__":
    fill()
