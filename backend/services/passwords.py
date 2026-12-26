from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError

_hasher = PasswordHasher()  # Argon2id


def make(password: str) -> str:
    return _hasher.hash(password)


# Checked when an email is unknown, so an answer takes the same time as for a known one.
NOBODY = make("nobody")


def fits(stored: str, password: str) -> bool:
    try:
        return _hasher.verify(stored, password)
    except (Argon2Error, InvalidHashError):
        return False
