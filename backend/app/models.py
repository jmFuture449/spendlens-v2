"""Data shapes for the API, plus the rules that make an expense valid.

FastAPI checks every incoming request against these classes and answers
with a clear 422 error if something doesn't fit, before our code runs.
"""

import re
from datetime import date
from typing import Literal

from pydantic import BaseModel, StrictInt, field_validator

ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class ExpenseIn(BaseModel):
    """What the client sends to create or edit an expense."""

    date: str
    amount_cents: StrictInt  # strict: 1250 is OK, 12.50 or "1250" is rejected
    description: str
    category_id: int | None = None

    @field_validator("date")
    @classmethod
    def date_must_be_iso(cls, value: str) -> str:
        # The pattern checks the shape (YYYY-MM-DD), fromisoformat checks it's a real day.
        if not ISO_DATE.match(value):
            raise ValueError("date must be in YYYY-MM-DD format")
        try:
            date.fromisoformat(value)
        except ValueError:
            raise ValueError(f"'{value}' is not a real calendar date")
        return value

    @field_validator("amount_cents")
    @classmethod
    def amount_must_be_positive(cls, value: int) -> int:
        if value <= 0:
            raise ValueError("amount_cents must be greater than 0")
        return value

    @field_validator("description")
    @classmethod
    def description_not_empty(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("description must not be empty")
        return value


class Expense(ExpenseIn):
    """An expense as stored in the database and sent back to the client."""

    id: int
    source: str  # 'manual' or 'csv'
    created_at: str


class Category(BaseModel):
    id: int
    name: str


class ImportResult(BaseModel):
    """Answer of POST /import: how many rows were stored, and why the others weren't."""

    imported: int
    errors: list[str]  # e.g. "Row 7: invalid date '32.13.2026'"
    categorized: int  # new expenses that got a category automatically (earlier choice or AI)
    uncategorized: int  # new expenses that are still without a category
    ai_status: str  # "ok", "no_key", "failed" or "not_needed"


# --- Budgets and monthly summary (phase 4) ------------------------------------

# A month in the URL, e.g. "2026-11". FastAPI answers 422 if it doesn't fit.
MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"


class BudgetIn(BaseModel):
    """What the client sends to set a budget: the monthly limit in cents."""

    limit_cents: StrictInt  # strict: 30000 is OK, 300.50 or "30000" is rejected

    @field_validator("limit_cents")
    @classmethod
    def limit_must_be_positive(cls, value: int) -> int:
        if value <= 0:
            raise ValueError("limit_cents must be greater than 0")
        return value


class Budget(BaseModel):
    month: str  # YYYY-MM
    category_id: int
    limit_cents: int


class SummaryLine(BaseModel):
    """One line of the monthly summary: a category (or "Uncategorized")."""

    category_id: int | None  # None for the "Uncategorized" line
    name: str
    spent_cents: int
    limit_cents: int | None  # None if there is no budget
    over_budget: bool


class MonthSummary(BaseModel):
    month: str
    total_cents: int
    categories: list[SummaryLine]


# --- Dashboard (phase 9) -------------------------------------------------------

class DashboardCategory(BaseModel):
    name: str                 # "Uncategorized" for expenses without a category
    cents: int                # spent this month so far
    previous_cents: int       # spent on the same days of last month


class MonthTotal(BaseModel):
    month: str
    total_cents: int


class CategoryChange(BaseModel):
    name: str
    difference_cents: int     # this month minus the same days of last month


class Dashboard(BaseModel):
    month: str
    previous_month: str
    days_in_month: int
    last_day: int                       # day of the newest expense this month, 0 = no expenses
    total_cents: int
    expense_count: int
    fixed_cents: int                    # Rent, Utilities, Insurance, Phone & internet, Savings & investments
    budget_cents: int                   # all budgets that apply this month
    budget_left_cents: int              # budgets minus spending in budgeted categories (can be below 0)
    budget_count: int
    running_cents: list[int]            # this month added up day by day, days 1..last_day
    previous_running_cents: list[int]   # last month added up day by day, every day
    previous_same_days_cents: int       # last month, days 1..last_day
    categories: list[DashboardCategory] # this month, biggest first
    months: list[MonthTotal]            # last 6 months up to this one
    trend: Literal["same", "more", "less", "no_previous"]
    biggest_change: CategoryChange | None
