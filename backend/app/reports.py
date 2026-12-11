"""Monthly summary: how much was spent per category, and is it over budget?

The rules (decided 2026-12-11, see PROGRESS.md):
- Every category is listed, A-Z, with 0 if nothing was spent.
- Expenses without a category get an extra "Uncategorized" line at the end,
  but only if there are any. That line never has a budget.
- A budget carries over to later months until a new one is set (db.py).
- Over budget means spent MORE than the limit; exactly the limit is OK.
"""

import sqlite3

from app import db
from app.models import MonthSummary, SummaryLine


def is_over_budget(spent_cents: int, limit_cents: int | None) -> bool:
    """No budget -> never over. Otherwise only when spending is above the limit."""
    return limit_cents is not None and spent_cents > limit_cents


def monthly_summary(conn: sqlite3.Connection, month: str) -> MonthSummary:
    """Build the summary for one month ("YYYY-MM")."""
    spent = db.spent_per_category(conn, month)    # {category_id: cents}, None = uncategorized
    limits = db.budgets_for_month(conn, month)    # {category_id: cents}

    lines = []
    for category in db.list_categories(conn):     # already sorted A-Z
        spent_cents = spent.get(category.id, 0)
        limit_cents = limits.get(category.id)
        lines.append(SummaryLine(
            category_id=category.id,
            name=category.name,
            spent_cents=spent_cents,
            limit_cents=limit_cents,
            over_budget=is_over_budget(spent_cents, limit_cents),
        ))

    if None in spent:
        lines.append(SummaryLine(
            category_id=None,
            name="Uncategorized",
            spent_cents=spent[None],
            limit_cents=None,
            over_budget=False,
        ))

    return MonthSummary(month=month, total_cents=sum(spent.values()), categories=lines)
