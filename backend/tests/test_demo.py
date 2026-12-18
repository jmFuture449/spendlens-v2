"""Demo mode for the hosted version (phase 8): a separate database with made-up data."""

import pytest

from app import categorizer, db, demo, reports


@pytest.fixture
def demo_db(tmp_path, monkeypatch):
    """Point the app at a throwaway database for this one test."""
    path = tmp_path / "demo.db"
    monkeypatch.setattr(db, "DB_PATH", path)
    return path


def count_expenses() -> int:
    conn = db.connect()
    count = len(db.list_expenses(conn))
    conn.close()
    return count


def test_demo_is_off_without_the_setting(monkeypatch):
    monkeypatch.delenv("SPENDLENS_DEMO", raising=False)
    assert demo.enabled() is False


def test_demo_is_on_with_the_setting(monkeypatch):
    monkeypatch.setenv("SPENDLENS_DEMO", "1")
    assert demo.enabled() is True


def test_fill_puts_three_months_and_budgets_in(demo_db):
    demo.fill()

    conn = db.connect()
    months = {e.date[:7] for e in db.list_expenses(conn)}
    assert months == {"2026-10", "2026-11", "2026-12"}
    # Budgets are set for October and carry over to the later months.
    december = {line.name: line for line in reports.monthly_summary(conn, "2026-12").categories}
    assert december["Groceries"].limit_cents == 35000
    conn.close()


def test_fill_starts_fresh_every_time(demo_db):
    demo.fill()
    first_count = count_expenses()
    conn = db.connect()
    db.delete_expense(conn, db.list_expenses(conn)[0].id)  # a visitor deletes something
    conn.close()

    demo.fill()  # the server restarts

    assert count_expenses() == first_count


def test_fill_never_asks_the_ai(demo_db, monkeypatch):
    """Even with a key set on the server, filling the demo must not use the Gemini quota."""
    monkeypatch.setenv("GEMINI_API_KEY", "made-up-key")

    def no_ai(*args, **kwargs):
        raise AssertionError("the demo filling called the AI")

    monkeypatch.setattr(categorizer, "_ask_gemini", no_ai)
    demo.fill()
    assert count_expenses() > 0


def test_start_if_enabled_switches_to_the_demo_database(tmp_path, monkeypatch):
    real = tmp_path / "spendlens.db"
    monkeypatch.setattr(db, "DB_PATH", real)
    monkeypatch.setattr(demo, "DEMO_DB", tmp_path / "demo.db")
    monkeypatch.setenv("SPENDLENS_DEMO", "1")

    demo.start_if_enabled()

    assert db.DB_PATH == tmp_path / "demo.db"
    assert count_expenses() > 0
    assert not real.exists()  # the real database is never opened


def test_start_if_enabled_does_nothing_without_the_setting(tmp_path, monkeypatch):
    real = tmp_path / "spendlens.db"
    monkeypatch.setattr(db, "DB_PATH", real)
    monkeypatch.delenv("SPENDLENS_DEMO", raising=False)

    demo.start_if_enabled()

    assert db.DB_PATH == real
