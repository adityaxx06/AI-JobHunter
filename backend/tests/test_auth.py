"""Login checks (app/core/auth.py).

Tokens are signed here with keys made for the test: no network, no Supabase,
no database (the profile lookup is replaced).
"""

import time
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.core import auth

SUPABASE_URL = "https://demo-project.supabase.co"
ISSUER = SUPABASE_URL + "/auth/v1"
USER = "5f0c6a8e-2b7d-4e6a-9c1b-3d2e4f5a6b7c"
STRANGER = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d"
MINE = "11111111-1111-1111-1111-111111111111"
THEIRS = "22222222-2222-2222-2222-222222222222"
SECRET = "legacy-shared-secret-for-tests-0123456789abcdef"

PRIVATE = ec.generate_private_key(ec.SECP256R1())
OTHER_PRIVATE = ec.generate_private_key(ec.SECP256R1())
REAL_SIGNING_KEY = auth._signing_key


def settings(**overrides):
    values = {"auth_enabled": True, "supabase_url": SUPABASE_URL, "supabase_jwt_secret": ""}
    values.update(overrides)
    return SimpleNamespace(**values)


@pytest.fixture
def login_on(monkeypatch):
    """Login switched on, tokens checked against PRIVATE, USER owns MINE."""
    monkeypatch.setattr(auth, "get_settings", lambda: settings())
    monkeypatch.setattr(auth, "_signing_key", lambda token, algorithm: PRIVATE.public_key())
    lookups = []

    def profile_ids_for_user(user_id):
        lookups.append(user_id)
        return [MINE] if user_id == USER else []

    monkeypatch.setattr("app.db.repositories.profiles.profile_ids_for_user", profile_ids_for_user)
    return lookups


def make_token(key=PRIVATE, algorithm="ES256", **claims):
    now = int(time.time())
    body = {
        "sub": USER,
        "aud": "authenticated",
        "iss": ISSUER,
        "role": "authenticated",
        "email": "owner@example.com",
        "iat": now,
        "exp": now + 3600,
    }
    body.update(claims)
    return jwt.encode({k: v for k, v in body.items() if v is not None}, key, algorithm=algorithm)


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def probe():
    """A tiny app with the same dependency, for checking it on its own."""
    app = FastAPI()

    @app.get("/p/{profile_id}")
    def by_path(profile_id: str, user=Depends(auth.require_user)):
        return {"user": user.id if user else None}

    @app.get("/q")
    def by_query(user=Depends(auth.require_user)):
        return {"user": user.id if user else None}

    return TestClient(app)


def real_app():
    from app.main import app

    return TestClient(app)


# --- the dependency on its own ---------------------------------------------------


def test_with_login_off_nothing_is_checked(monkeypatch):
    monkeypatch.setattr(auth, "get_settings", lambda: settings(auth_enabled=False))
    response = probe().get(f"/p/{THEIRS}")
    assert response.status_code == 200
    assert response.json() == {"user": None}


def test_a_valid_token_opens_your_own_profile(login_on):
    client = probe()
    assert client.get(f"/p/{MINE}", headers=bearer(make_token())).json() == {"user": USER}
    assert client.get(f"/p/{MINE.upper()}", headers=bearer(make_token())).status_code == 200
    assert client.get(f"/q?profile_id={MINE}", headers=bearer(make_token())).status_code == 200
    assert client.get("/q", headers=bearer(make_token())).status_code == 200


@pytest.mark.parametrize(
    "headers",
    [{}, {"Authorization": "Basic abc"}, {"Authorization": "Bearer "}, {"Authorization": "Bearer not-a-jwt"}],
    ids=["missing", "basic", "empty", "garbage"],
)
def test_no_usable_token_is_401(login_on, headers):
    response = probe().get(f"/p/{MINE}", headers=headers)
    assert response.status_code == 401
    assert response.json()["detail"]["code"] == "unauthorized"
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "token",
    [
        make_token(key=OTHER_PRIVATE),
        make_token(exp=int(time.time()) - 600, iat=int(time.time()) - 4200),
        make_token(aud="anon"),
        make_token(iss="https://other-project.supabase.co/auth/v1"),
        make_token(role="anon"),
        make_token(role="service_role"),
        make_token(sub=None),
        make_token(sub="not-a-uuid"),
        jwt.encode({"sub": USER, "aud": "authenticated", "iss": ISSUER, "role": "authenticated",
                    "exp": int(time.time()) + 600}, None, algorithm="none"),
    ],
    ids=["forged", "expired", "audience", "issuer", "anon-role", "service-role", "no-subject",
         "bad-subject", "unsigned"],
)
def test_untrustworthy_tokens_are_401(login_on, token):
    assert probe().get(f"/p/{MINE}", headers=bearer(token)).status_code == 401


def test_an_expired_token_says_so(login_on):
    expired = make_token(exp=int(time.time()) - 600, iat=int(time.time()) - 4200)
    detail = probe().get("/q", headers=bearer(expired)).json()["detail"]
    assert "expired" in detail["message"]


def test_someone_elses_profile_is_403(login_on):
    client = probe()
    assert client.get(f"/p/{THEIRS}", headers=bearer(make_token())).status_code == 403
    assert client.get(f"/q?profile_id={THEIRS}", headers=bearer(make_token())).status_code == 403
    # A real account with no profile linked yet can't open any profile either.
    assert client.get(f"/p/{MINE}", headers=bearer(make_token(sub=STRANGER))).status_code == 403


def test_the_profile_lookup_is_cached(login_on):
    client = probe()
    for _ in range(3):
        assert client.get(f"/p/{MINE}", headers=bearer(make_token())).status_code == 200
    assert login_on == [USER]


def test_database_down_during_the_lookup_is_503(login_on, monkeypatch):
    def down(user_id):
        raise RuntimeError("connection refused")

    monkeypatch.setattr("app.db.repositories.profiles.profile_ids_for_user", down)
    assert probe().get(f"/p/{MINE}", headers=bearer(make_token())).status_code == 503


def test_legacy_shared_secret_tokens(login_on, monkeypatch):
    monkeypatch.setattr(auth, "_signing_key", REAL_SIGNING_KEY)
    client = probe()
    good = make_token(key=SECRET, algorithm="HS256")
    wrong = make_token(key="some-other-secret-0123456789abcdef0123", algorithm="HS256")

    # No secret configured: HS256 tokens can't be trusted.
    assert client.get(f"/p/{MINE}", headers=bearer(good)).status_code == 401

    monkeypatch.setattr(auth, "get_settings", lambda: settings(supabase_jwt_secret=SECRET))
    assert client.get(f"/p/{MINE}", headers=bearer(good)).status_code == 200
    assert client.get(f"/p/{MINE}", headers=bearer(wrong)).status_code == 401


def test_signing_keys_come_from_the_project_and_are_cached(login_on, monkeypatch):
    made = []

    class FakeJWKClient:
        def __init__(self, url, **options):
            made.append(url)

        def get_signing_key_from_jwt(self, token):
            return SimpleNamespace(key=PRIVATE.public_key())

    monkeypatch.setattr(auth, "_signing_key", REAL_SIGNING_KEY)
    monkeypatch.setattr(auth.jwt, "PyJWKClient", FakeJWKClient)
    monkeypatch.setattr(auth, "_jwks_clients", {})
    client = probe()
    for _ in range(2):
        assert client.get(f"/p/{MINE}", headers=bearer(make_token())).status_code == 200
    assert made == [ISSUER + "/.well-known/jwks.json"]


def test_unreachable_signing_keys_are_503_not_a_sign_out(login_on, monkeypatch):
    def unreachable(token, algorithm):
        raise jwt.PyJWKClientConnectionError("down")

    monkeypatch.setattr(auth, "_signing_key", unreachable)
    response = probe().get(f"/p/{MINE}", headers=bearer(make_token()))
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "auth_unavailable"


def test_login_on_without_supabase_url_is_503(login_on, monkeypatch):
    monkeypatch.setattr(auth, "get_settings", lambda: settings(supabase_url=""))
    response = probe().get(f"/p/{MINE}", headers=bearer(make_token()))
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "auth_not_configured"


# --- the real app ------------------------------------------------------------------


def test_health_checks_stay_open(login_on):
    assert real_app().get("/api/health").status_code == 200


def test_api_routes_need_a_token(login_on):
    client = real_app()
    assert client.get("/api/runs").status_code == 401
    assert client.get("/api/runs", headers=bearer(make_token())).status_code == 200
    assert client.get(f"/api/insights/{THEIRS}", headers=bearer(make_token())).status_code == 403
    assert client.post(f"/api/apply-kit/{THEIRS}/{MINE}", headers=bearer(make_token())).status_code == 403


def test_me_names_your_profile(login_on):
    client = real_app()
    assert client.get("/api/me", headers=bearer(make_token())).json() == {
        "auth_enabled": True,
        "user_id": USER,
        "email": "owner@example.com",
        "profile_id": MINE,
    }
    unlinked = client.get("/api/me", headers=bearer(make_token(sub=STRANGER))).json()
    assert unlinked["profile_id"] is None


def test_me_with_login_off(monkeypatch):
    monkeypatch.setattr(auth, "get_settings", lambda: settings(auth_enabled=False))
    assert real_app().get("/api/me").json() == {
        "auth_enabled": False,
        "user_id": None,
        "email": None,
        "profile_id": None,
    }


def test_browsers_may_send_the_token(login_on):
    from app.core.config import get_settings

    origin = get_settings().frontend_url.split(",")[0].strip()
    response = real_app().options(
        "/api/me",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    assert response.status_code == 200
    assert "authorization" in response.headers["access-control-allow-headers"].lower()
