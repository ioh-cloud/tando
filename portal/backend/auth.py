"""Environment-backed login with revocable, eight-hour server-side sessions and admin/viewer roles."""
import hashlib
import secrets
import time
from collections import defaultdict

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
import httpx
from pydantic import BaseModel, Field
from config import get_settings
from oidc import build_authorization_url, generate_pkce_pair, map_keycloak_role
from session_store import MemorySessionStore, RedisSessionStore, build_redis_client

router = APIRouter()
COOKIE = "tando_session"
TTL = 8 * 60 * 60
sessions = {}
attempts = defaultdict(list)
_memory_store = MemorySessionStore(sessions=sessions, attempts=attempts)
_redis_store: RedisSessionStore | None = None


def get_session_store():
    """Return RedisSessionStore when configured, else the legacy in-memory store."""
    global _redis_store
    settings = get_settings()
    if settings.tando_session_backend.lower() == "redis" and settings.tando_redis_url:
        if _redis_store is None:
            _redis_store = RedisSessionStore(
                build_redis_client(settings.tando_redis_url),
                prefix=settings.tando_redis_prefix,
            )
        return _redis_store
    return _memory_store


class Credentials(BaseModel):
    username: str = Field(max_length=256)
    password: str = Field(max_length=1024)


def session_info(request: Request) -> tuple[str, str]:
    """Return (username, role) for a valid session; sessions without a role are admins."""
    token = request.cookies.get(COOKIE, "")
    session = get_session_store().get_session(token)
    if not session:
        raise HTTPException(401, "Please sign in to continue")
    return session["username"], session.get("role", "admin")


def require_session(request: Request):
    return session_info(request)[0]


def check_origin(request: Request):
    # Same-origin browser requests only; never trust forwarded host headers.
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in {
        f"http://{request.headers.get('host')}",
        f"https://{request.headers.get('host')}",
    }:
        raise HTTPException(403, "Origin not allowed")


def _audit_login(request: Request, username: str, role: str, status: int):
    import store  # imported lazily: store depends on settings, auth is imported first
    try:
        store.execute("""INSERT INTO audit (ts, username, role, method, path, status, address)
                         VALUES (?, ?, ?, 'POST', '/api/auth/login', ?, ?)""",
                      (time.time(), username[:256], role, status, request.client.host if request.client else ""))
    except Exception:
        pass


@router.post("/login")
def login(credentials: Credentials, request: Request, response: Response):
    try:
        result = _login(credentials, request, response)
    except HTTPException as exc:
        _audit_login(request, credentials.username, "-", exc.status_code)
        raise
    _audit_login(request, credentials.username, result["role"], 200)
    return result


def _login(credentials: Credentials, request: Request, response: Response):
    check_origin(request)
    settings = get_settings()
    if not settings.portal_username or not settings.portal_password:
        raise HTTPException(503, "Portal login is not configured")
    now = time.time()
    store_backend = get_session_store()
    address = request.client.host if request.client else "unknown"
    if not store_backend.record_login_attempt(address, window_seconds=300, max_attempts=10):
        raise HTTPException(429, "Too many attempts. Try again in five minutes.")
    digest = lambda value: hashlib.sha256(value.encode()).digest()
    accounts = [(settings.portal_username, settings.portal_password, "admin")]
    if (
        settings.tando_local_login_owner_only is not True
        and settings.portal_viewer_username
        and settings.portal_viewer_password
    ):
        accounts.append((settings.portal_viewer_username, settings.portal_viewer_password, "viewer"))
    role = None
    for username, password, account_role in accounts:
        valid_user = secrets.compare_digest(digest(credentials.username), digest(username))
        valid_password = secrets.compare_digest(digest(credentials.password), digest(password))
        if valid_user and valid_password:
            role = account_role
    if role is None:
        raise HTTPException(401, "Incorrect username or password")
    previous = request.cookies.get(COOKIE, "")
    if previous:
        store_backend.delete_session(previous)
    token = secrets.token_urlsafe(32)
    store_backend.set_session(token, {"username": credentials.username, "role": role, "exp": now + TTL}, TTL)
    response.set_cookie(COOKIE, token, max_age=TTL, httponly=True,
                        secure=settings.portal_cookie_secure, samesite="strict", path="/api")
    response.headers["Cache-Control"] = "no-store"
    return {"username": credentials.username, "role": role}


@router.get("/session")
def session(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    username, role = session_info(request)
    return {"username": username, "role": role}


@router.post("/logout")
def logout(request: Request, response: Response):
    check_origin(request)
    token = request.cookies.get(COOKIE, "")
    if token:
        get_session_store().delete_session(token)
    response.delete_cookie(COOKIE, path="/api")
    return {"ok": True}


@router.get("/oidc/login")
def oidc_login():
    """Redirect user to Keycloak authorization endpoint with PKCE S256."""
    settings = get_settings()
    if not (settings.keycloak_issuer_url and settings.keycloak_client_id and settings.keycloak_redirect_uri):
        raise HTTPException(503, "Keycloak OIDC is not configured")
    state = secrets.token_urlsafe(24)
    verifier, challenge = generate_pkce_pair()
    get_session_store().save_oidc_state(state, {"verifier": verifier}, ttl_seconds=600)
    url = build_authorization_url(
        issuer_url=settings.keycloak_issuer_url,
        client_id=settings.keycloak_client_id,
        redirect_uri=settings.keycloak_redirect_uri,
        state=state,
        code_challenge=challenge,
    )
    return RedirectResponse(url, status_code=302)


@router.get("/oidc/callback")
def oidc_callback(code: str, state: str, request: Request, response: Response):
    """Exchange Keycloak authorization code, verify explicit Tando role, and start session."""
    settings = get_settings()
    if not (settings.keycloak_issuer_url and settings.keycloak_client_id and settings.keycloak_redirect_uri):
        raise HTTPException(503, "Keycloak OIDC is not configured")
    store_backend = get_session_store()
    saved = store_backend.pop_oidc_state(state)
    if not saved or not saved.get("verifier"):
        raise HTTPException(400, "Invalid or expired OIDC state")

    issuer = settings.keycloak_issuer_url.rstrip("/")
    token_url = f"{issuer}/protocol/openid-connect/token"
    userinfo_url = f"{issuer}/protocol/openid-connect/userinfo"
    form = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": settings.keycloak_redirect_uri,
        "client_id": settings.keycloak_client_id,
        "code_verifier": saved["verifier"],
    }
    if settings.keycloak_client_secret:
        form["client_secret"] = settings.keycloak_client_secret

    try:
        with httpx.Client(timeout=10.0) as client:
            tok_res = client.post(token_url, data=form)
            tok_res.raise_for_status()
            tokens = tok_res.json()
            access_token = tokens.get("access_token", "")
            if not access_token:
                raise HTTPException(401, "Missing access token from Keycloak")
            ui_res = client.get(userinfo_url, headers={"Authorization": f"Bearer {access_token}"})
            ui_res.raise_for_status()
            claims = ui_res.json()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(502, "Failed to verify identity with Keycloak")

    role = map_keycloak_role(claims, settings.keycloak_client_id, settings.keycloak_role_prefix)
    username = claims.get("email") or claims.get("preferred_username") or claims.get("sub", "")
    if role is None:
        _audit_login(request, username, "-", 403)
        raise HTTPException(403, "Your account does not have an assigned Tando role")

    now = time.time()
    token = secrets.token_urlsafe(32)
    store_backend.set_session(
        token,
        {"username": username, "role": role, "oidc_sub": claims.get("sub", ""), "exp": now + TTL},
        TTL,
    )
    redirect = RedirectResponse("/", status_code=302)
    redirect.set_cookie(
        COOKIE, token, max_age=TTL, httponly=True,
        secure=settings.portal_cookie_secure, samesite="strict", path="/api",
    )
    redirect.headers["Cache-Control"] = "no-store"
    _audit_login(request, username, role, 200)
    return redirect
