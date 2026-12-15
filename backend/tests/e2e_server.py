"""Backend for the Playwright browser tests (npm run e2e), on a throwaway database.

Playwright starts this script before the tests. It:
1. fills a test database in the Windows temp folder (never backend/spendlens.db) with the
   November 2026 sample statement and six budgets (see e2e_data.py),
2. starts the normal backend on port 8001, using that database.

The tests also refill the data before each test. The file name doesn't start with "test_",
so pytest doesn't run it.
"""
import e2e_data  # sets the throwaway database path before the backend is loaded

e2e_data.fill()

import uvicorn  # noqa: E402

from app.main import app  # noqa: E402

uvicorn.run(app, port=8001)
