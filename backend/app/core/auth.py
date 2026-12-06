"""Login checks for the API (Supabase Auth access tokens).

With AUTH_ENABLED=true every /api route except the health checks needs
``Authorization: Bearer <access token>`` from a Supabase sign-in, and a route
that names a profile (in its path, or as ?profile_id=) only answers for the
profile linked to that account (profiles.user_id, migration 005).

Tokens are checked here, with no network call per request:
- projects on Supabase's signing keys (ES256/RS256): the public keys come from
  {SUPABASE_URL}/auth/v1/.well-known/jwks.json, fetched once and cached;
- projects on the legacy shared secret (HS256): SUPABASE_JWT_SECRET.

Expired, forged, wrong-audience or wrong-issuer tokens get 401; another
account's profile gets 403. Tokens and keys are never logged.
With AUTH_ENABLED off (the default) nothing here runs.
"""

import logging
import time
from dataclasses import dataclass
from typing import Optional
from uuid import UUID

import jwt
from fastapi import HTTPException, Request

from app.api.deps import db_unavailable
from app.core.config import get_settings

logger = logging.getLogger("ai-jobhunter.auth")

AUDIENCE = "authenticated"
ALGORITHMS = ("ES256", "RS256", "HS256")
LEEWAY_SECONDS = 30
PROFILE_CACHE_SECONDS = 60


@dataclass(frozen=True)
class CurrentUser:
    id: str
    email: Optional[str]


def _error(status: int, code: str, message: str) -> HTTPException:
    headers = {"WWW-Authenticate": "Bearer"} if status == 401 else None
    return HTTPException(status_code=status, detail={"code": code, "message": message}, headers=headers)


def _unauthorized(message: str = "Sign in to continue.") -> HTTPException:
    return _error(401, "unauthorized", message)


def _issuer() -> str:
    return f"{get_settings().supabase_url.strip().rstrip('/')}/auth/v1"


_jwks_clients: dict = {}


def _signing_key(token: str, algorithm: str):
    """The key that must have signed this token. Tests replace this."""
    if algorithm == "HS256":
        secret = get_settings().supabase_jwt_secret.strip()
        if not secret:
            # A legacy-secret token while only the signing keys are configured.
            raise jwt.InvalidTokenError("no shared secret configured")
        return secret
    url = f"{_issuer()}/.well-known/jwks.json"
    client = _jwks_clients.get(url)
    if client is None:
        client = _jwks_clients[url] = jwt.PyJWKClient(url, cache_keys=True, lifespan=3600, timeout=5)
    return client.get_signing_key_from_jwt(token).key


def verify_token(token: str) -> CurrentUser:
    """The user a Supabase access token belongs to; raises 401 (or 503) when it can't be trusted."""
    try:
        algorithm = jwt.get_unverified_header(token).get("alg")
    except jwt.PyJWTError:
        raise _unauthorized()
    if algorithm not in ALGORITHMS:
        raise _unauthorized()
    try:
        key = _signing_key(token, algorithm)
        claims = jwt.decode(
            token,
            key,
            algorithms=[algorithm],
            audience=AUDIENCE,
            issuer=_issuer(),
            leeway=LEEWAY_SECONDS,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.ExpiredSignatureError:
        raise _unauthorized("Your session expired. Sign in again.")
    except jwt.PyJWKClientConnectionError:
        logger.warning("could not fetch the Supabase signing keys")
        raise _error(503, "auth_unavailable", "Couldn't check your sign-in right now. Try again in a minute.")
    except (jwt.PyJWTError, ValueError) as exc:
        logger.info("rejected an access token: %s", type(exc).__name__)
        raise _unauthorized()
    if claims.get("role") != "authenticated":
        raise _unauthorized()
    subject = str(claims.get("sub", ""))
    try:
        UUID(subject)
    except ValueError:
        raise _unauthorized()
    email = claims.get("email")
    return CurrentUser(id=subject, email=email if isinstance(email, str) and email else None)


_profile_cache: dict = {}


def owned_profiles(user_id: str) -> frozenset:
    """Profile ids linked to this account, cached for a minute."""
    now = time.monotonic()
    hit = _profile_cache.get(user_id)
    if hit and now - hit[0] < PROFILE_CACHE_SECONDS:
        return hit[1]
    from app.db.repositories import profiles as repo

    try:
        ids = frozenset(profile_id.lower() for profile_id in repo.profile_ids_for_user(user_id))
    except Exception as exc:
        raise db_unavailable(exc)
    _profile_cache[user_id] = (now, ids)
    return ids


def require_user(request: Request) -> Optional[CurrentUser]:
    """Router dependency: the signed-in user, or None while login is switched off."""
    settings = get_settings()
    if not settings.auth_enabled:
        return None
    if not settings.supabase_url.strip():
        logger.error("AUTH_ENABLED is true but SUPABASE_URL is empty")
        raise _error(503, "auth_not_configured", "Login isn't set up on the server yet.")
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise _unauthorized()
    user = verify_token(token.strip())
    requested = request.path_params.get("profile_id") or request.query_params.get("profile_id")
    if requested and str(requested).strip().lower() not in owned_profiles(user.id):
        raise _error(403, "forbidden", "That profile belongs to another account.")
    return user
