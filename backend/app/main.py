"""SpendLens API: the FastAPI app and its routes.

Routes stay thin: they translate HTTP to function calls and back.
Business logic lives in db.py (and later importer.py, reports.py).
"""

import sqlite3
from collections.abc import Iterator

from fastapi import Depends, FastAPI, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from app import db, importer
from app.models import Category, Expense, ExpenseIn, ImportResult

app = FastAPI(title="SpendLens API")

# The React dev server runs on a different port (5173) than this API (8001).
# Browsers block such cross-origin calls unless the API explicitly allows them.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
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


@app.get("/hello")
def hello() -> dict[str, str]:
    """Phase 1 check: proves the frontend can reach the backend."""
    return {"message": "Hello from SpendLens!"}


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
