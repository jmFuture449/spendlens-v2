"""Tests for budgets and the monthly summary (phase 4).

PUT /budgets/{month}/{category_id}   body {"limit_cents": 30000}
    -> 200 {"month": "2026-11", "category_id": 1, "limit_cents": 30000}

GET /summary/{month}
    -> 200 {
         "month": "2026-11",
         "total_cents": 154714,
         "categories": [   # all categories A-Z, then "Uncategorized" (only if used)
           {"category_id": 1, "name": "Groceries", "spent_cents": 32620,
            "limit_cents": 30000, "over_budget": true},
           ...
         ]
       }

Written BEFORE the code, from the decisions of 2026-12-11 in PROGRESS.md.
Expected November totals were computed from statement_2026-11.csv, not guessed.
"""

from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"

# Spending per category in statement_2026-11.csv (computed with Python).
NOVEMBER = {
    "Eating out": 9830, "Groceries": 32620, "Health": 2375, "Leisure": 6190,
    "Other": 0, "Rent": 85000, "Transport": 17800,
}
NOVEMBER_UNCATEGORIZED = 899
NOVEMBER_TOTAL = 154714


# --- Helpers --------------------------------------------------------------------

def category_ids(client) -> dict[str, int]:
    return {c["name"]: c["id"] for c in client.get("/categories").json()}


def set_budget(client, month: str, category: str, limit_cents: int):
    category_id = category_ids(client)[category]
    return client.put(f"/budgets/{month}/{category_id}", json={"limit_cents": limit_cents})


def add_expense(client, date: str, amount_cents: int, category: str | None = None):
    body = {"date": date, "amount_cents": amount_cents, "description": "Test"}
    if category:
        body["category_id"] = category_ids(client)[category]
    assert client.post("/expenses", json=body).status_code == 201


def import_november(client):
    data = (FIXTURES / "statement_2026-11.csv").read_bytes()
    assert client.post("/import", files={"file": ("nov.csv", data, "text/csv")}).json()["errors"] == []


def summary(client, month: str) -> dict:
    response = client.get(f"/summary/{month}")
    assert response.status_code == 200, response.text
    return response.json()


def line(result: dict, name: str) -> dict:
    """One category line from a summary, found by name."""
    return next(c for c in result["categories"] if c["name"] == name)


# --- Setting budgets ------------------------------------------------------------

def test_set_budget(client, groceries_id):
    response = client.put(f"/budgets/2026-11/{groceries_id}", json={"limit_cents": 30000})

    assert response.status_code == 200
    assert response.json() == {"month": "2026-11", "category_id": groceries_id, "limit_cents": 30000}


def test_setting_a_budget_again_replaces_it(client):
    set_budget(client, "2026-11", "Groceries", 30000)
    set_budget(client, "2026-11", "Groceries", 25000)

    assert line(summary(client, "2026-11"), "Groceries")["limit_cents"] == 25000


def test_budget_for_unknown_category_is_404(client):
    response = client.put("/budgets/2026-11/999", json={"limit_cents": 30000})
    assert response.status_code == 404


@pytest.mark.parametrize("bad_month", ["2026-13", "2026-1", "11-2026", "2026-11-01", "nov"])
def test_budget_with_invalid_month_is_rejected(client, groceries_id, bad_month):
    response = client.put(f"/budgets/{bad_month}/{groceries_id}", json={"limit_cents": 30000})
    assert response.status_code == 422


@pytest.mark.parametrize("bad_limit", [0, -100, 300.50, "30000", None])
def test_budget_with_invalid_limit_is_rejected(client, groceries_id, bad_limit):
    # Whole cents above 0, same rule as expense amounts.
    response = client.put(f"/budgets/2026-11/{groceries_id}", json={"limit_cents": bad_limit})
    assert response.status_code == 422


# --- Summary: totals ------------------------------------------------------------

def test_summary_of_imported_november(client):
    import_november(client)
    result = summary(client, "2026-11")

    assert result["month"] == "2026-11"
    assert result["total_cents"] == NOVEMBER_TOTAL
    for name, spent in NOVEMBER.items():
        assert line(result, name)["spent_cents"] == spent, name
    assert line(result, "Uncategorized")["spent_cents"] == NOVEMBER_UNCATEGORIZED


def test_summary_only_counts_its_own_month(client):
    add_expense(client, "2026-10-31", 1000, "Groceries")
    add_expense(client, "2026-11-01", 2000, "Groceries")
    add_expense(client, "2026-11-30", 3000, "Groceries")
    add_expense(client, "2026-12-01", 4000, "Groceries")

    result = summary(client, "2026-11")
    assert line(result, "Groceries")["spent_cents"] == 5000
    assert result["total_cents"] == 5000


def test_all_categories_are_listed_even_without_expenses(client):
    result = summary(client, "2026-11")  # empty database

    names = [c["name"] for c in result["categories"]]
    assert names == [
        "Clothing", "Drugstore", "Eating out", "Groceries", "Health", "Insurance", "Leisure", "Other",
        "Phone & internet", "Rent", "Savings & investments", "Transport", "Utilities",
    ]
    assert all(c["spent_cents"] == 0 for c in result["categories"])
    assert result["total_cents"] == 0


def test_uncategorized_line_comes_last_and_only_when_needed(client):
    add_expense(client, "2026-11-05", 899)  # no category

    result = summary(client, "2026-11")
    last = result["categories"][-1]
    assert last == {
        "category_id": None, "name": "Uncategorized", "spent_cents": 899,
        "limit_cents": None, "over_budget": False,
    }
    # A month without uncategorized expenses has no such line.
    assert "Uncategorized" not in [c["name"] for c in summary(client, "2026-12")["categories"]]


@pytest.mark.parametrize("bad_month", ["2026-13", "2026-1", "november", "2026-11-01"])
def test_summary_with_invalid_month_is_rejected(client, bad_month):
    assert client.get(f"/summary/{bad_month}").status_code == 422


# --- Summary: budgets and over-budget flags ------------------------------------

def test_over_budget_flags_for_november(client):
    import_november(client)
    set_budget(client, "2026-11", "Groceries", 30000)   # spent 326.20 -> over
    set_budget(client, "2026-11", "Eating out", 8000)   # spent 98.30  -> over
    set_budget(client, "2026-11", "Transport", 20000)   # spent 178.00 -> fine
    set_budget(client, "2026-11", "Rent", 85000)        # spent exactly 850.00 -> fine

    result = summary(client, "2026-11")
    assert line(result, "Groceries")["over_budget"] is True
    assert line(result, "Eating out")["over_budget"] is True
    assert line(result, "Transport")["over_budget"] is False
    assert line(result, "Rent")["over_budget"] is False  # exactly the limit is OK
    assert line(result, "Groceries")["limit_cents"] == 30000


@pytest.mark.parametrize(
    "spent, over",
    [(29999, False), (30000, False), (30001, True)],  # one cent over is over
)
def test_over_budget_only_when_spending_more_than_the_limit(client, spent, over):
    set_budget(client, "2026-11", "Groceries", 30000)
    add_expense(client, "2026-11-10", spent, "Groceries")

    assert line(summary(client, "2026-11"), "Groceries")["over_budget"] is over


def test_category_without_budget_is_never_over(client):
    add_expense(client, "2026-11-10", 999999, "Leisure")

    leisure = line(summary(client, "2026-11"), "Leisure")
    assert leisure["limit_cents"] is None
    assert leisure["over_budget"] is False


# --- Summary: budgets carry over to later months --------------------------------

def test_budget_carries_over_to_later_months(client):
    set_budget(client, "2026-11", "Groceries", 30000)

    assert line(summary(client, "2026-12"), "Groceries")["limit_cents"] == 30000
    assert line(summary(client, "2027-03"), "Groceries")["limit_cents"] == 30000


def test_budget_does_not_apply_to_earlier_months(client):
    set_budget(client, "2026-11", "Groceries", 30000)
    assert line(summary(client, "2026-10"), "Groceries")["limit_cents"] is None


def test_new_budget_applies_from_its_month_on(client):
    set_budget(client, "2026-11", "Groceries", 30000)
    set_budget(client, "2027-02", "Groceries", 35000)

    assert line(summary(client, "2027-01"), "Groceries")["limit_cents"] == 30000  # still the old one
    assert line(summary(client, "2027-02"), "Groceries")["limit_cents"] == 35000
    assert line(summary(client, "2027-06"), "Groceries")["limit_cents"] == 35000
    assert line(summary(client, "2026-11"), "Groceries")["limit_cents"] == 30000  # past unchanged


def test_carried_over_budget_also_flags_over_budget(client):
    set_budget(client, "2026-11", "Groceries", 30000)
    add_expense(client, "2026-12-10", 31000, "Groceries")

    assert line(summary(client, "2026-12"), "Groceries")["over_budget"] is True


def test_budgets_are_per_category(client):
    set_budget(client, "2026-11", "Groceries", 30000)

    result = summary(client, "2026-11")
    assert line(result, "Groceries")["limit_cents"] == 30000
    assert line(result, "Rent")["limit_cents"] is None
