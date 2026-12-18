"""Database layer: connection, schema, starter data and all expense queries.

Routes in main.py call these functions; they never write SQL themselves.
"""

import sqlite3
from pathlib import Path

from app.models import Budget, Category, Expense, ExpenseIn

# The database file lives in backend/ and is ignored by git (*.db).
# Tests point this at a temporary file instead.
DB_PATH = Path(__file__).resolve().parent.parent / "spendlens.db"

STARTER_CATEGORIES = [
    "Groceries", "Rent", "Transport", "Eating out", "Leisure", "Health", "Other",
    # Added 2026-12-16 (Jacqueline decided), so fewer expenses end up in "Other".
    # An existing database gets them on the next start (INSERT OR IGNORE in connect()).
    "Clothing", "Insurance", "Phone & internet", "Savings & investments", "Drugstore",
    "Utilities",  # added later on 2026-12-16, taken out of Rent (Jacqueline decided)
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS categories (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS expenses (
    id           INTEGER PRIMARY KEY,
    date         TEXT    NOT NULL,                -- ISO YYYY-MM-DD
    amount_cents INTEGER NOT NULL,                -- money as whole cents, never floats
    description  TEXT    NOT NULL,
    category_id  INTEGER REFERENCES categories(id),
    source       TEXT    NOT NULL CHECK (source IN ('manual', 'csv')),
    created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS budgets (
    id          INTEGER PRIMARY KEY,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    month       TEXT    NOT NULL,                 -- YYYY-MM
    limit_cents INTEGER NOT NULL,
    UNIQUE (category_id, month)
);
"""


class UnknownCategoryError(ValueError):
    """Raised when an expense points to a category id that doesn't exist."""


def connect() -> sqlite3.Connection:
    """Open the database, making sure the tables and starter categories exist."""
    # FastAPI may open the connection in one worker thread and use it in another
    # during the same request; each request still gets its own connection.
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row  # rows behave like dicts: row["date"]
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA)
    conn.executemany(
        "INSERT OR IGNORE INTO categories (name) VALUES (?)",
        [(name,) for name in STARTER_CATEGORIES],
    )
    conn.commit()
    return conn


# --- Categories ---------------------------------------------------------------

def list_categories(conn: sqlite3.Connection) -> list[Category]:
    rows = conn.execute("SELECT id, name FROM categories ORDER BY name").fetchall()
    return [Category(**dict(row)) for row in rows]


def _check_category(conn: sqlite3.Connection, category_id: int | None) -> None:
    if category_id is None:
        return
    row = conn.execute("SELECT 1 FROM categories WHERE id = ?", (category_id,)).fetchone()
    if row is None:
        raise UnknownCategoryError(f"category {category_id} does not exist")


# --- Expenses -----------------------------------------------------------------

def list_expenses(conn: sqlite3.Connection) -> list[Expense]:
    """All expenses, newest date first."""
    rows = conn.execute("SELECT * FROM expenses ORDER BY date DESC, id DESC").fetchall()
    return [Expense(**dict(row)) for row in rows]


def get_expense(conn: sqlite3.Connection, expense_id: int) -> Expense | None:
    row = conn.execute("SELECT * FROM expenses WHERE id = ?", (expense_id,)).fetchone()
    return Expense(**dict(row)) if row else None


def create_expense(conn: sqlite3.Connection, data: ExpenseIn, source: str = "manual") -> Expense:
    _check_category(conn, data.category_id)
    cursor = conn.execute(
        "INSERT INTO expenses (date, amount_cents, description, category_id, source) "
        "VALUES (?, ?, ?, ?, ?)",
        (data.date, data.amount_cents, data.description, data.category_id, source),
    )
    conn.commit()
    return get_expense(conn, cursor.lastrowid)


def expense_exists(conn: sqlite3.Connection, data: ExpenseIn) -> bool:
    """True if an expense with the same date, amount and description is already stored.

    Used by the CSV import to skip rows that were imported before.
    """
    row = conn.execute(
        "SELECT 1 FROM expenses WHERE date = ? AND amount_cents = ? AND description = ?",
        (data.date, data.amount_cents, data.description),
    ).fetchone()
    return row is not None


def descriptions_on(conn: sqlite3.Connection, date: str, amount_cents: int) -> list[str]:
    """The descriptions of all expenses with this date and amount (for the import's duplicate check)."""
    rows = conn.execute(
        "SELECT description FROM expenses WHERE date = ? AND amount_cents = ?", (date, amount_cents)
    )
    return [row["description"] for row in rows]


def last_category_for(conn: sqlite3.Connection, description: str) -> int | None:
    """The category of the most recent (by date) categorized expense with this description.

    Capitals don't matter ("REWE" = "Rewe"). Compared in Python, because SQLite's lower()
    ignores umlauts. Used by the AI categorization to reuse earlier choices.
    """
    wanted = description.casefold()
    rows = conn.execute(
        "SELECT description, category_id FROM expenses WHERE category_id IS NOT NULL "
        "ORDER BY date DESC, id DESC"
    )
    for row in rows:
        if row["description"].casefold() == wanted:
            return row["category_id"]
    return None


def set_category(conn: sqlite3.Connection, expense_id: int, category_id: int) -> None:
    """Give one expense a category (used by the AI categorization after an import)."""
    _check_category(conn, category_id)
    conn.execute("UPDATE expenses SET category_id = ? WHERE id = ?", (category_id, expense_id))
    conn.commit()


def update_expense(conn: sqlite3.Connection, expense_id: int, data: ExpenseIn) -> Expense | None:
    """Replace an expense's fields. Returns None if the expense doesn't exist."""
    _check_category(conn, data.category_id)
    cursor = conn.execute(
        "UPDATE expenses SET date = ?, amount_cents = ?, description = ?, category_id = ? "
        "WHERE id = ?",
        (data.date, data.amount_cents, data.description, data.category_id, expense_id),
    )
    conn.commit()
    if cursor.rowcount == 0:
        return None
    return get_expense(conn, expense_id)


def delete_expense(conn: sqlite3.Connection, expense_id: int) -> bool:
    """Delete an expense. Returns False if it didn't exist."""
    cursor = conn.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
    conn.commit()
    return cursor.rowcount > 0


# --- Budgets and monthly totals (phase 4) -----------------------------------------

def set_budget(conn: sqlite3.Connection, month: str, category_id: int, limit_cents: int) -> Budget:
    """Store the budget for one category and month, replacing an existing one."""
    _check_category(conn, category_id)
    # "ON CONFLICT ... DO UPDATE": if this category already has a budget for this
    # month (the table allows only one), change it instead of adding a second row.
    conn.execute(
        "INSERT INTO budgets (category_id, month, limit_cents) VALUES (?, ?, ?) "
        "ON CONFLICT (category_id, month) DO UPDATE SET limit_cents = excluded.limit_cents",
        (category_id, month, limit_cents),
    )
    conn.commit()
    return Budget(month=month, category_id=category_id, limit_cents=limit_cents)


def budgets_for_month(conn: sqlite3.Connection, month: str) -> dict[int, int]:
    """{category_id: limit_cents} of the budgets that apply in this month.

    Budgets carry over: for each category, take the newest budget from this
    month or earlier. "YYYY-MM" strings sort like dates, so <= and MAX work.
    """
    rows = conn.execute(
        "SELECT category_id, limit_cents FROM budgets AS b "
        "WHERE month = (SELECT MAX(month) FROM budgets "
        "               WHERE category_id = b.category_id AND month <= ?)",
        (month,),
    ).fetchall()
    return {row["category_id"]: row["limit_cents"] for row in rows}


def spent_per_category(conn: sqlite3.Connection, month: str) -> dict[int | None, int]:
    """{category_id: total cents} spent in this month. None = uncategorized."""
    # Dates are stored as YYYY-MM-DD, so the first 7 characters are the month.
    rows = conn.execute(
        "SELECT category_id, SUM(amount_cents) AS spent FROM expenses "
        "WHERE substr(date, 1, 7) = ? GROUP BY category_id",
        (month,),
    ).fetchall()
    return {row["category_id"]: row["spent"] for row in rows}


def amounts_in_month(conn: sqlite3.Connection, month: str) -> list[tuple[int, int | None, int]]:
    """Every expense of this month as (day, category_id, cents); category_id None = uncategorized."""
    rows = conn.execute(
        "SELECT CAST(substr(date, 9, 2) AS INTEGER) AS day, category_id, amount_cents FROM expenses "
        "WHERE substr(date, 1, 7) = ?",
        (month,),
    ).fetchall()
    return [(row["day"], row["category_id"], row["amount_cents"]) for row in rows]
