"""Monthly summary: how much was spent per category, and is it over budget?

The rules (decided 2026-12-11, see PROGRESS.md):
- Every category is listed, A-Z, with 0 if nothing was spent.
- Expenses without a category get an extra "Uncategorized" line at the end,
  but only if there are any. That line never has a budget.
- A budget carries over to later months until a new one is set (db.py).
- Over budget means spent MORE than the limit; exactly the limit is OK.
"""

import calendar
import sqlite3

from app import db
from app.models import CategoryChange, Dashboard, DashboardCategory, MonthSummary, MonthTotal, SummaryLine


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


# --- Dashboard (phase 9) -------------------------------------------------------
# Rules from PLAN.md "Phase 9: dashboard" (Jacqueline decided, 2026-12-18):
# - "So far" means up to the day of the newest expense in the month.
# - Comparisons use the SAME days of last month, never a running month against a full one.
# - Fixed costs are these categories; the rest is "day-to-day spending".

FIXED_COST_CATEGORIES = {"Rent", "Utilities", "Insurance", "Phone & internet", "Savings & investments"}
SAME_PERCENT = 5        # within ±5 % of last month counts as "about the same"
MONTHS_SHOWN = 6        # bars in "Last 6 months"


def shift_month(month: str, step: int) -> str:
    """("2026-01", -1) -> "2025-12"."""
    year, number = int(month[:4]), int(month[5:7])
    index = year * 12 + (number - 1) + step
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def days_in(month: str) -> int:
    return calendar.monthrange(int(month[:4]), int(month[5:7]))[1]


def running_totals(amounts: list[tuple[int, int | None, int]], days: int) -> list[int]:
    """Spending added up day by day: element 0 is day 1, the last one is day `days`."""
    per_day = [0] * (days + 1)
    for day, _, cents in amounts:
        per_day[day] += cents
    totals, running = [], 0
    for day in range(1, days + 1):
        running += per_day[day]
        totals.append(running)
    return totals


def trend(now_cents: int, before_cents: int) -> str:
    """Compare this month so far with the same days of last month."""
    if before_cents == 0:
        return "no_previous"
    if abs(now_cents - before_cents) * 100 <= before_cents * SAME_PERCENT:
        return "same"
    return "more" if now_cents > before_cents else "less"


def dashboard(conn: sqlite3.Connection, month: str) -> Dashboard:
    """Everything the dashboard shows for one month ("YYYY-MM")."""
    previous_month = shift_month(month, -1)
    names = {c.id: c.name for c in db.list_categories(conn)}

    def name_of(category_id: int | None) -> str:
        return names.get(category_id, "Uncategorized")

    now = db.amounts_in_month(conn, month)
    before = db.amounts_in_month(conn, previous_month)
    last_day = max((day for day, _, _ in now), default=0)
    before_same_days = [a for a in before if a[0] <= last_day]

    # Per category: this month, and the same days of last month
    spent: dict[str, int] = {}
    spent_before: dict[str, int] = {}
    for _, category_id, cents in now:
        spent[name_of(category_id)] = spent.get(name_of(category_id), 0) + cents
    for _, category_id, cents in before_same_days:
        spent_before[name_of(category_id)] = spent_before.get(name_of(category_id), 0) + cents

    categories = [
        DashboardCategory(name=name, cents=cents, previous_cents=spent_before.get(name, 0))
        for name, cents in sorted(spent.items(), key=lambda item: (-item[1], item[0]))
    ]

    # Biggest change in euros, also for categories with nothing this month
    changes = {name: spent.get(name, 0) - spent_before.get(name, 0) for name in spent.keys() | spent_before.keys()}
    # sorted() first, so a tie goes to the name that comes first A-Z
    biggest = max(sorted(changes.items()), key=lambda item: abs(item[1]), default=None)
    biggest_change = CategoryChange(name=biggest[0], difference_cents=biggest[1]) if biggest and biggest[1] else None

    # Budgets: only categories that have one count for "budget left"
    limits = db.budgets_for_month(conn, month)
    spent_in_budgeted = sum(cents for _, category_id, cents in now if category_id in limits)

    total = sum(cents for _, _, cents in now)
    previous_same_days = sum(cents for _, _, cents in before_same_days)
    months = [shift_month(month, step) for step in range(1 - MONTHS_SHOWN, 1)]

    return Dashboard(
        month=month,
        previous_month=previous_month,
        days_in_month=days_in(month),
        last_day=last_day,
        total_cents=total,
        expense_count=len(now),
        fixed_cents=sum(cents for name, cents in spent.items() if name in FIXED_COST_CATEGORIES),
        budget_cents=sum(limits.values()),
        budget_left_cents=sum(limits.values()) - spent_in_budgeted,
        budget_count=len(limits),
        running_cents=running_totals(now, last_day),
        previous_running_cents=running_totals(before, days_in(previous_month)),
        previous_same_days_cents=previous_same_days,
        categories=categories,
        months=[
            MonthTotal(month=m, total_cents=sum(cents for _, _, cents in db.amounts_in_month(conn, m)))
            for m in months
        ],
        trend=trend(total, previous_same_days),
        biggest_change=biggest_change,
    )
