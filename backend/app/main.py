"""SpendLens API: the FastAPI app and its routes.

Routes stay thin: business logic lives in db.py, importer.py and reports.py (added in later phases).
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="SpendLens API")

# The React dev server runs on a different port (5173) than this API (8000).
# Browsers block such cross-origin calls unless the API explicitly allows them.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/hello")
def hello() -> dict[str, str]:
    """Phase 1 check: proves the frontend can reach the backend."""
    return {"message": "Hello from SpendLens!"}
