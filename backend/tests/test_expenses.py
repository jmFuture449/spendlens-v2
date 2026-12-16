"""Tests for the expense and category endpoints (phase 2)."""

import pytest


def valid_expense(**changes):
    """A valid expense body; pass keyword arguments to change single fields."""
    body = {"date": "2026-11-03", "amount_cents": 1250, "description": "Bäckerei Müller"}
    body.update(changes)
    return body


# --- Categories ---------------------------------------------------------------

def test_starter_categories_exist(client):
    names = {c["name"] for c in client.get("/categories").json()}
    assert names == {
        "Groceries", "Rent", "Transport", "Eating out", "Leisure", "Health", "Other",
        # added 2026-12-16 (Jacqueline decided), so fewer expenses end up in "Other"
        "Clothing", "Insurance", "Phone & internet", "Savings & investments",
        "Drugstore",  # added later on 2026-12-16
        "Utilities",  # added later on 2026-12-16, taken out of Rent
    }


# --- Create and list ------------------------------------------------------------

def test_new_database_has_no_expenses(client):
    assert client.get("/expenses").json() == []


def test_create_expense_and_list_it(client, groceries_id):
    response = client.post("/expenses", json=valid_expense(category_id=groceries_id))

    assert response.status_code == 201
    created = response.json()
    assert created["id"] > 0
    assert created["amount_cents"] == 1250
    assert created["description"] == "Bäckerei Müller"  # umlauts survive the round trip
    assert created["category_id"] == groceries_id
    assert created["source"] == "manual"
    assert client.get("/expenses").json() == [created]


def test_create_expense_without_category(client):
    response = client.post("/expenses", json=valid_expense())
    assert response.status_code == 201
    assert response.json()["category_id"] is None


def test_description_is_trimmed(client):
    response = client.post("/expenses", json=valid_expense(description="  Coffee  "))
    assert response.json()["description"] == "Coffee"


def test_expenses_are_listed_newest_first(client):
    client.post("/expenses", json=valid_expense(date="2026-11-01", description="Older"))
    client.post("/expenses", json=valid_expense(date="2026-11-20", description="Newer"))

    descriptions = [e["description"] for e in client.get("/expenses").json()]
    assert descriptions == ["Newer", "Older"]


# --- Validation: bad input is rejected, not stored ------------------------------

@pytest.mark.parametrize(
    "bad_date",
    ["03.11.2026", "11/03/2026", "2026-13-01", "2026-02-30", "not a date", ""],
)
def test_invalid_date_is_rejected(client, bad_date):
    response = client.post("/expenses", json=valid_expense(date=bad_date))
    assert response.status_code == 422
    assert client.get("/expenses").json() == []


@pytest.mark.parametrize("bad_amount", [0, -500, 12.50, "1250", None])
def test_invalid_amount_is_rejected(client, bad_amount):
    response = client.post("/expenses", json=valid_expense(amount_cents=bad_amount))
    assert response.status_code == 422


@pytest.mark.parametrize("bad_description", ["", "   "])
def test_empty_description_is_rejected(client, bad_description):
    response = client.post("/expenses", json=valid_expense(description=bad_description))
    assert response.status_code == 422


@pytest.mark.parametrize("missing_field", ["date", "amount_cents", "description"])
def test_missing_field_is_rejected(client, missing_field):
    body = valid_expense()
    del body[missing_field]
    assert client.post("/expenses", json=body).status_code == 422


def test_unknown_category_is_rejected(client):
    response = client.post("/expenses", json=valid_expense(category_id=9999))
    assert response.status_code == 400
    assert "9999" in response.json()["detail"]


# --- Edit ---------------------------------------------------------------------

def test_update_expense(client, groceries_id):
    created = client.post("/expenses", json=valid_expense()).json()

    response = client.put(
        f"/expenses/{created['id']}",
        json=valid_expense(amount_cents=999, description="Bakery", category_id=groceries_id),
    )

    assert response.status_code == 200
    updated = response.json()
    assert updated["amount_cents"] == 999
    assert updated["description"] == "Bakery"
    assert updated["category_id"] == groceries_id
    assert updated["created_at"] == created["created_at"]  # creation time stays


def test_update_missing_expense_returns_404(client):
    assert client.put("/expenses/9999", json=valid_expense()).status_code == 404


def test_update_with_invalid_data_changes_nothing(client):
    created = client.post("/expenses", json=valid_expense()).json()

    response = client.put(f"/expenses/{created['id']}", json=valid_expense(amount_cents=-1))

    assert response.status_code == 422
    assert client.get("/expenses").json() == [created]


# --- Delete -------------------------------------------------------------------

def test_delete_expense(client):
    created = client.post("/expenses", json=valid_expense()).json()

    response = client.delete(f"/expenses/{created['id']}")

    assert response.status_code == 204
    assert client.get("/expenses").json() == []


def test_delete_missing_expense_returns_404(client):
    assert client.delete("/expenses/9999").status_code == 404


def test_deleting_one_expense_keeps_the_others(client):
    first = client.post("/expenses", json=valid_expense(description="Keep me")).json()
    second = client.post("/expenses", json=valid_expense(description="Delete me")).json()

    client.delete(f"/expenses/{second['id']}")

    assert client.get("/expenses").json() == [first]
