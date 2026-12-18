"""SpendLens API: the FastAPI app and its routes.

Routes stay thin: they translate HTTP to function calls and back.
Business logic lives in db.py, importer.py and reports.py.
"""

import os
import sqlite3
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Path, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.middleware.cors import CORSMiddleware

from app import auth, db, demo, importer, reports
from app.models import (
    MONTH_PATTERN,
    Budget,
    BudgetIn,
    Category,
    Dashboard,
    Expense,
    ExpenseIn,
    ImportResult,
    MonthSummary,
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Runs once when the server starts. In demo mode (hosted version only) it switches
    to the demo database and fills it with made-up data; on the laptop it does nothing."""
    demo.start_if_enabled()
    yield


# Reads "Authorization: Bearer <password>" and adds an "Authorize" button to /docs.
bearer = HTTPBearer(auto_error=False)


def require_password(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> None:
    """Runs before every route. Refuses the call (401) if the server has a password set
    and the request doesn't bring the right one. See auth.py."""
    given = credentials.credentials if credentials else None
    if not auth.password_ok(given, auth.expected_password()):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "password missing or wrong", headers={"WWW-Authenticate": "Bearer"}
        )


app = FastAPI(title="SpendLens API", lifespan=lifespan, dependencies=[Depends(require_password)])

# The React dev server runs on a different port (5173) than this API (8001).
# Browsers block such cross-origin calls unless the API explicitly allows them.
# The hosted frontend (GitHub Pages, phase 8) is allowed through the server setting
# SPENDLENS_FRONTEND_URL, e.g. https://jmfuture449.github.io (no path, no slash at the end).
hosted_frontend = os.environ.get("SPENDLENS_FRONTEND_URL", "").strip().rstrip("/")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"] + ([hosted_frontend] if hosted_frontend else []),
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_conn() -> Iterator[sqlite3.Connection]:
    """Give each request its own database connection and close it afterwards."""
    conn = db.connect()
    try:
        yield conn
    finally:
        conn.close()


@app.get("/categories")
def get_categories(conn: sqlite3.Connection = Depends(get_conn)) -> list[Category]:
    return db.list_categories(conn)


@app.get("/expenses")
def get_expenses(conn: sqlite3.Connection = Depends(get_conn)) -> list[Expense]:
    return db.list_expenses(conn)


@app.post("/expenses", status_code=status.HTTP_201_CREATED)
def post_expense(data: ExpenseIn, conn: sqlite3.Connection = Depends(get_conn)) -> Expense:
    try:
        return db.create_expense(conn, data)
    except db.UnknownCategoryError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error))


@app.put("/expenses/{expense_id}")
def put_expense(
    expense_id: int, data: ExpenseIn, conn: sqlite3.Connection = Depends(get_conn)
) -> Expense:
    try:
        expense = db.update_expense(conn, expense_id, data)
    except db.UnknownCategoryError as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error))
    if expense is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"expense {expense_id} not found")
    return expense


@app.post("/import")
def import_csv(file: UploadFile, conn: sqlite3.Connection = Depends(get_conn)) -> ImportResult:
    """Upload a CSV file. Always answers 200: bad rows are listed in "errors"."""
    return importer.import_csv(conn, file.file.read())


@app.delete("/expenses/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_expense(expense_id: int, conn: sqlite3.Connection = Depends(get_conn)) -> None:
    if not db.delete_expense(conn, expense_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"expense {expense_id} not found")


# A month in the URL like "2026-11"; anything else gets a 422 answer.
Month = Annotated[str, Path(pattern=MONTH_PATTERN, examples=["2026-11"])]


@app.put("/budgets/{month}/{category_id}")
def put_budget(
    month: Month, category_id: int, data: BudgetIn, conn: sqlite3.Connection = Depends(get_conn)
) -> Budget:
    """Set the monthly limit for one category. It also applies to later months until changed."""
    try:
        return db.set_budget(conn, month, category_id, data.limit_cents)
    except db.UnknownCategoryError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error))


@app.get("/summary/{month}")
def get_summary(month: Month, conn: sqlite3.Connection = Depends(get_conn)) -> MonthSummary:
    """Totals per category for one month, with budgets and over-budget flags."""
    return reports.monthly_summary(conn, month)


@app.get("/dashboard/{month}")
def get_dashboard(month: Month, conn: sqlite3.Connection = Depends(get_conn)) -> Dashboard:
    """Key figures, day-by-day totals, categories and the last 6 months (phase 9)."""
    return reports.dashboard(conn, month)
