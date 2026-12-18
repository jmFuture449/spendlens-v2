"""Shared test setup: every test gets a fresh, empty database in a temp folder."""

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    # Point the app at a throwaway database file for this one test.
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")
    return TestClient(app)


@pytest.fixture
def groceries_id(client):
    """The id of the 'Groceries' starter category."""
    categories = client.get("/categories").json()
    return next(c["id"] for c in categories if c["name"] == "Groceries")


@pytest.fixture(autouse=True)
def no_real_ai_key(monkeypatch):
    """Tests never use a real Gemini key: no network, no cost, no real data sent.

    Tests that need the AI set a made-up key and a fake API (see test_categorizer.py).
    """
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)


@pytest.fixture(autouse=True)
def no_password_or_demo(monkeypatch):
    """Tests run like the laptop: no shared password, no demo mode (phase 8).

    Tests that need them set them themselves (see test_auth.py, test_demo.py).
    """
    monkeypatch.delenv("SPENDLENS_PASSWORD", raising=False)
    monkeypatch.delenv("SPENDLENS_DEMO", raising=False)
