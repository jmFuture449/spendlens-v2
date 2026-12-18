"""The shared password for the hosted version (phase 8).

On the server, the setting SPENDLENS_PASSWORD holds one password (no user accounts).
When it is set, every API call must send it as the header "Authorization: Bearer <password>".
It protects the Gemini free quota and the demo data from strangers.
On the laptop the setting is not there, so every call is let through as before.
"""

import os
import secrets


def expected_password() -> str | None:
    """The password from the server's settings, or None when there is none."""
    return os.environ.get("SPENDLENS_PASSWORD") or None


def password_ok(given: str | None, expected: str | None) -> bool:
    """True if no password is set, or if the given one matches exactly."""
    if not expected:
        return True
    if given is None:
        return False
    # compare_digest takes the same time whether the first or the last letter is wrong,
    # so an attacker can't guess the password letter by letter from the answer times.
    return secrets.compare_digest(given.encode("utf-8"), expected.encode("utf-8"))
