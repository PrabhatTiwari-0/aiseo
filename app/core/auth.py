"""Stateless HMAC-SHA256 token signing and PBKDF2 password hashing."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def hash_password(password: str) -> str:
    """Hash a plaintext password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("ascii"), 120_000)
    return f"{salt}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored salt$digest hash."""
    if "$" not in stored_hash:
        return False
    salt, expected_hex = stored_hash.split("$", 1)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("ascii"), 120_000)
    return hmac.compare_digest(digest.hex(), expected_hex)


def _sign_claims(claims: dict[str, Any], secret: str) -> str:
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64url_encode(json.dumps(claims, separators=(",", ":")).encode())
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = _b64url_encode(hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"


def _decode_claims(token: str, secret: str) -> dict[str, Any] | None:
    parts = token.split(".")
    if len(parts) != 3:
        return None
    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = _b64url_encode(hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest())
    if not hmac.compare_digest(sig_b64, expected_sig):
        return None
    try:
        claims = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return None
    if not isinstance(claims, dict) or int(claims.get("exp", 0)) < int(time.time()):
        return None
    return claims


def _password_fingerprint(password_hash: str) -> str:
    return hashlib.sha256(password_hash.encode("utf-8")).hexdigest()[:16]


def create_access_token(
    user_id: str,
    email: str,
    plan_tier: str,
    secret: str,
    ttl_seconds: int = 86_400 * 7,
    token_version: int = 1,
) -> str:
    """Create a signed compact JWT-compatible bearer token."""
    return _sign_claims(
        {
            "sub": user_id,
            "email": email,
            "plan": plan_tier,
            "tv": int(token_version),
            "exp": int(time.time()) + ttl_seconds,
        },
        secret,
    )


def decode_access_token(token: str, secret: str) -> dict[str, Any] | None:
    """Verify signature and expiration of a bearer token; return claims or None."""
    claims = _decode_claims(token, secret)
    if not claims or claims.get("purpose"):
        return None
    return claims


def create_reset_token(
    user_id: str,
    password_hash: str,
    secret: str,
    ttl_seconds: int = 900,
) -> str:
    """Create a short-lived single-use password-reset token bound to current password hash."""
    return _sign_claims(
        {
            "sub": user_id,
            "purpose": "password_reset",
            "fp": _password_fingerprint(password_hash),
            "exp": int(time.time()) + ttl_seconds,
        },
        secret,
    )


def decode_reset_token_unverified_sub(token: str, secret: str) -> dict[str, Any] | None:
    """Verify signature and purpose of a password-reset token before checking password fingerprint."""
    claims = _decode_claims(token, secret)
    if not claims or claims.get("purpose") != "password_reset" or "sub" not in claims:
        return None
    return claims


def verify_reset_token_fingerprint(claims: dict[str, Any], password_hash: str) -> bool:
    """Confirm reset token still matches user's current password hash (single-use check)."""
    fp = str(claims.get("fp", ""))
    if not fp:
        return False
    return hmac.compare_digest(fp, _password_fingerprint(password_hash))
