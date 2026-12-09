"""Data shapes for the API, plus the rules that make an expense valid.

FastAPI checks every incoming request against these classes and answers
with a clear 422 error if something doesn't fit, before our code runs.
"""

import re
from datetime import date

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
