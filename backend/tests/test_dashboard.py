"""Tests for the dashboard (phase 9).

GET /dashboard/{month}
    -> 200 {
         "month": "2026-12", "previous_month": "2026-11", "days_in_month": 31,
         "last_day": 9,                     # day of the newest expense this month, 0 = none
         "total_cents": 110968, "expense_count": 8,
         "fixed_cents": 85000,              # Rent, Utilities, Insurance, Phone & internet, Savings & investments
         "budget_cents": 156000, "budget_left_cents": 54930, "budget_count": 6,
         "running_cents": [...],            # this month added up day by day, days 1..last_day
         "previous_running_cents": [...],   # last month added up day by day, every day
         "previous_same_days_cents": 111225,  # last month, days 1..last_day
         "categories": [{"name": "Rent", "cents": 85000, "previous_cents": 85000}, ...],  # biggest first
         "months": [{"month": "2026-07", "total_cents": 0}, ...],  # last 6 months up to this one
         "trend": "same",                   # "same" (within 5 %), "more", "less", "no_previous"
         "biggest_change": {"name": "Groceries", "difference_cents": -11155}  # or null
       }

Written BEFORE the code, from the approved mockup (PLAN.md "Phase 9: dashboard").
Expected numbers were computed from the statement_2026-*.csv fixtures with Python, not guessed.
"""

from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"

# Budgets like the hosted demo (backend/app/demo.py): 1.560,00 € in 6 categories
BUDGETS = {"Groceries": 35000, "Rent": 85000, "Transport": 15000, "Eating out": 8000, "Leisure": 8000, "Health": 5000}

# November added up day by day (statement_2026-11.csv, 30 days)
NOVEMBER_RUNNING = [
    85000, 85510, 94355, 94355, 100155, 103805, 103805, 103805, 111225, 111225,
    111225, 115425, 115425, 117800, 121000, 121000, 130130, 130130, 130130, 133120,
    133120, 135100, 135100, 135100, 141815, 141815, 141815, 153815, 154714, 154714,
]
# December added up day by day (statement_2026-12.csv, expenses until the 9th)
DECEMBER_RUNNING = [85000, 85380, 90620, 90620, 96420, 97870, 106869, 110069, 110968]


# --- Helpers --------------------------------------------------------------------

def category_ids(client) -> dict[str, int]:
    return {c["name"]: c["id"] for c in client.get("/categories").json()}


def import_statement(client, month: str):
    data = (FIXTURES / f"statement_{month}.csv").read_bytes()
    response = client.post("/import", files={"file": (f"{month}.csv", data, "text/csv")})
    assert response.json()["errors"] == []


def set_budgets(client, month: str = "2026-10"):
    ids = category_ids(client)
    for name, cents in BUDGETS.items():
        assert client.put(f"/budgets/{month}/{ids[name]}", json={"limit_cents": cents}).status_code == 200


def add_expense(client, date: str, amount_cents: int, category: str | None = None):
    body = {"date": date, "amount_cents": amount_cents, "description": "Test"}
    if category:
        body["category_id"] = category_ids(client)[category]
    assert client.post("/expenses", json=body).status_code == 201


def dashboard(client, month: str) -> dict:
    response = client.get(f"/dashboard/{month}")
    assert response.status_code == 200
    return response.json()


@pytest.fixture
def demo(client):
    """The hosted demo's data: October to December 2026 plus six budgets."""
    for month in ("2026-10", "2026-11", "2026-12"):
        import_statement(client, month)
    set_budgets(client)
    return client


# --- The demo month: December 2026, expenses until the 9th ------------------------

def test_key_figures(demo):
    d = dashboard(demo, "2026-12")
    assert d["month"] == "2026-12"
    assert d["previous_month"] == "2026-11"
    assert d["days_in_month"] == 31
    assert d["last_day"] == 9
    assert d["total_cents"] == 110968
    assert d["expense_count"] == 8


def test_fixed_costs_are_rent_utilities_insurance_phone_and_savings(demo):
    add_expense(demo, "2026-12-04", 6000, "Utilities")
    add_expense(demo, "2026-12-04", 2000, "Insurance")
    add_expense(demo, "2026-12-04", 3000, "Phone & internet")
    add_expense(demo, "2026-12-04", 10000, "Savings & investments")
    d = dashboard(demo, "2026-12")
    assert d["fixed_cents"] == 85000 + 6000 + 2000 + 3000 + 10000
    assert d["total_cents"] == 110968 + 21000


def test_budget_left_counts_only_budgeted_categories(demo):
    d = dashboard(demo, "2026-12")
    assert d["budget_cents"] == 156000
    assert d["budget_count"] == 6
    # spent in budgeted categories: Rent 850 + Groceries 56,20 + Transport 58 + Eating out 14,50 + Leisure 32
    # ("Other" 89,99 and Uncategorized 8,99 have no budget)
    assert d["budget_left_cents"] == 156000 - 101070


def test_budget_left_can_go_below_zero(client):
    set_budgets(client)
    add_expense(client, "2026-12-01", 200000, "Rent")
    assert dashboard(client, "2026-12")["budget_left_cents"] == 156000 - 200000


def test_running_totals_for_both_months(demo):
    d = dashboard(demo, "2026-12")
    assert d["running_cents"] == DECEMBER_RUNNING
    assert d["previous_running_cents"] == NOVEMBER_RUNNING


def test_previous_month_same_days(demo):
    # November 1–9: Rent 850 + Groceries 167,75 + Transport 58 + Eating out 36,50
    assert dashboard(demo, "2026-12")["previous_same_days_cents"] == 111225


def test_categories_biggest_first_with_same_days_of_last_month(demo):
    d = dashboard(demo, "2026-12")
    assert d["categories"] == [
        {"name": "Rent", "cents": 85000, "previous_cents": 85000},
        {"name": "Other", "cents": 8999, "previous_cents": 0},
        {"name": "Transport", "cents": 5800, "previous_cents": 5800},
        {"name": "Groceries", "cents": 5620, "previous_cents": 16775},
        {"name": "Leisure", "cents": 3200, "previous_cents": 0},
        {"name": "Eating out", "cents": 1450, "previous_cents": 3650},
        {"name": "Uncategorized", "cents": 899, "previous_cents": 0},
    ]


def test_last_six_months_up_to_this_one(demo):
    assert dashboard(demo, "2026-12")["months"] == [
        {"month": "2026-07", "total_cents": 0},
        {"month": "2026-08", "total_cents": 0},
        {"month": "2026-09", "total_cents": 0},
        {"month": "2026-10", "total_cents": 123293},
        {"month": "2026-11", "total_cents": 154714},
        {"month": "2026-12", "total_cents": 110968},
    ]


def test_insight_same_as_last_month_and_biggest_change(demo):
    # 1.109,68 € against 1.112,25 €: within 5 % -> "about the same"
    d = dashboard(demo, "2026-12")
    assert d["trend"] == "same"
    # Groceries 56,20 against 167,75: the biggest change in euros
    assert d["biggest_change"] == {"name": "Groceries", "difference_cents": -11155}


# --- Insight rules ----------------------------------------------------------------

def test_trend_more_and_less(client):
    add_expense(client, "2026-11-02", 10000, "Groceries")
    add_expense(client, "2026-12-02", 10600, "Groceries")  # 6 % more
    assert dashboard(client, "2026-12")["trend"] == "more"
    add_expense(client, "2026-11-02", 2000, "Groceries")   # now 12.000 against 10.600: 11.7 % less
    assert dashboard(client, "2026-12")["trend"] == "less"


def test_exactly_five_percent_is_still_the_same(client):
    add_expense(client, "2026-11-02", 10000, "Groceries")
    add_expense(client, "2026-12-02", 10500, "Groceries")
    assert dashboard(client, "2026-12")["trend"] == "same"


def test_no_previous_month_to_compare_with(client):
    add_expense(client, "2026-12-02", 1000, "Groceries")
    d = dashboard(client, "2026-12")
    assert d["trend"] == "no_previous"
    assert d["previous_running_cents"] == [0] * 30


def test_later_days_of_last_month_dont_count_for_the_comparison(client):
    add_expense(client, "2026-11-02", 1000, "Groceries")
    add_expense(client, "2026-11-20", 50000, "Rent")       # after the 2nd: not compared
    add_expense(client, "2026-12-02", 1000, "Groceries")
    d = dashboard(client, "2026-12")
    assert d["previous_same_days_cents"] == 1000
    assert d["trend"] == "same"
    assert d["biggest_change"] is None                    # nothing changed


def test_biggest_change_includes_categories_missing_this_month(client):
    add_expense(client, "2026-11-01", 30000, "Leisure")
    add_expense(client, "2026-12-01", 1000, "Groceries")
    assert dashboard(client, "2026-12")["biggest_change"] == {"name": "Leisure", "difference_cents": -30000}


# --- Edges ------------------------------------------------------------------------

def test_empty_month(client):
    d = dashboard(client, "2026-12")
    assert d["last_day"] == 0
    assert d["total_cents"] == 0
    assert d["expense_count"] == 0
    assert d["running_cents"] == []
    assert d["categories"] == []
    assert d["budget_cents"] == 0 and d["budget_count"] == 0
    assert d["trend"] == "no_previous"
    assert d["biggest_change"] is None


def test_january_compares_with_december_of_the_year_before(client):
    add_expense(client, "2025-12-31", 1000, "Groceries")
    add_expense(client, "2026-01-03", 1000, "Groceries")
    d = dashboard(client, "2026-01")
    assert d["previous_month"] == "2025-12"
    assert len(d["previous_running_cents"]) == 31
    assert [m["month"] for m in d["months"]] == ["2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01"]


def test_last_day_beyond_the_shorter_previous_month(client):
    # March 31 against February (28 days in 2026): all of February counts
    add_expense(client, "2026-02-27", 1000, "Groceries")
    add_expense(client, "2026-03-31", 1000, "Groceries")
    d = dashboard(client, "2026-03")
    assert d["last_day"] == 31
    assert d["previous_same_days_cents"] == 1000


def test_bad_month_is_rejected(client):
    assert client.get("/dashboard/2026-13").status_code == 422
    assert client.get("/dashboard/December").status_code == 422
