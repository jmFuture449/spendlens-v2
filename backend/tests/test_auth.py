"""The shared password for the hosted version (phase 8).

With SPENDLENS_PASSWORD set, every route needs "Authorization: Bearer <password>".
Without the setting (on the laptop), nothing changes.
"""

import pytest

from app import auth

PASSWORD = "made-up-test-password"


@pytest.fixture
def with_password(monkeypatch):
    monkeypatch.setenv("SPENDLENS_PASSWORD", PASSWORD)


# --- The check itself -----------------------------------------------------------


def test_no_password_set_lets_everything_through():
    assert auth.password_ok(given=None, expected=None) is True
    assert auth.password_ok(given=None, expected="") is True


def test_right_password_is_ok():
    assert auth.password_ok(given=PASSWORD, expected=PASSWORD) is True


@pytest.mark.parametrize("given", [None, "", "wrong", PASSWORD + " ", PASSWORD.upper()])
def test_missing_or_wrong_password_is_refused(given):
    assert auth.password_ok(given=given, expected=PASSWORD) is False


def test_umlauts_in_the_password_work():
    assert auth.password_ok(given="Grüße-aus-Köln", expected="Grüße-aus-Köln") is True


# --- Through the API ------------------------------------------------------------


def test_without_the_setting_no_header_is_needed(client):
    assert client.get("/categories").status_code == 200


@pytest.mark.parametrize(
    "path", ["/categories", "/expenses", "/summary/2026-11"]
)
def test_with_the_setting_reading_needs_the_password(client, with_password, path):
    response = client.get(path)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_with_the_setting_changing_needs_the_password(client, with_password):
    expense = {"date": "2026-11-03", "amount_cents": 1250, "description": "Bakery", "category_id": None}
    assert client.post("/expenses", json=expense).status_code == 401
    assert client.post("/import", files={"file": ("a.csv", b"date,amount,description\n")}).status_code == 401
    assert client.get("/expenses", headers={"Authorization": f"Bearer {PASSWORD}"}).json() == []


def test_wrong_password_is_refused(client, with_password):
    response = client.get("/categories", headers={"Authorization": "Bearer wrong"})
    assert response.status_code == 401


def test_right_password_works(client, with_password):
    response = client.get("/categories", headers={"Authorization": f"Bearer {PASSWORD}"})
    assert response.status_code == 200


def test_test_page_stays_reachable(client, with_password):
    """/docs shows no data; it has an "Authorize" button to enter the password."""
    assert client.get("/docs").status_code == 200


def test_hosted_frontend_may_call_the_api():
    """The browser asks first (a CORS "preflight") whether GitHub Pages may send the password."""
    import importlib
    import os

    from fastapi.testclient import TestClient

    import app.main

    os.environ["SPENDLENS_FRONTEND_URL"] = "https://example.github.io/"
    try:
        main = importlib.reload(app.main)  # the setting is read when the app is built
        response = TestClient(main.app).options(
            "/categories",
            headers={
                "Origin": "https://example.github.io",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization",
            },
        )
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == "https://example.github.io"
    finally:
        del os.environ["SPENDLENS_FRONTEND_URL"]
        importlib.reload(app.main)
