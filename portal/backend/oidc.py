"""Keycloak OIDC helper aligned with Ranu (confidential client + PKCE S256 + explicit roles).

Pure helpers (PKCE, URL builder, role mapper) stay dependency-light so they can be
unit-tested offline without live Keycloak or FastAPI.
"""
from __future__ import annotations

import base64
import hashlib
import secrets
from urllib.parse import urlencode


ROLE_PRIORITY = ("admin", "editor", "viewer")


def generate_pkce_pair() -> tuple[str, str]:
    """Return (code_verifier, code_challenge) using RFC 7636 S256."""
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def build_authorization_url(
    issuer_url: str,
    client_id: str,
    redirect_uri: str,
    state: str,
    code_challenge: str,
    scope: str = "openid email profile",
) -> str:
    """Build Keycloak authorization endpoint URL with PKCE S256."""
    base = issuer_url.rstrip("/")
    params = urlencode(
        {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "scope": scope,
            "state": state,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
        }
    )
    return f"{base}/protocol/openid-connect/auth?{params}"


def extract_claim_roles(claims: dict, client_id: str) -> set[str]:
    """Collect realm roles and client-specific resource_access roles from Keycloak claims."""
    roles: set[str] = set()
    realm_access = claims.get("realm_access")
    if isinstance(realm_access, dict):
        roles.update(str(r) for r in realm_access.get("roles", []) if r)
    resource_access = claims.get("resource_access")
    if isinstance(resource_access, dict) and client_id:
        client_access = resource_access.get(client_id)
        if isinstance(client_access, dict):
            roles.update(str(r) for r in client_access.get("roles", []) if r)
    direct = claims.get("roles")
    if isinstance(direct, list):
        roles.update(str(r) for r in direct if r)
    return roles


def map_keycloak_role(claims: dict, client_id: str, role_prefix: str = "tando_") -> str | None:
    """Map explicit Keycloak roles to Tando role.

    Aligned with Ranu policy: realm membership alone does NOT grant access.
    Users must hold an explicit ``<prefix>admin``, ``<prefix>editor``, or ``<prefix>viewer``
    role (either as a realm role or under ``resource_access[client_id]``).
    Returns ``None`` if the user is not authorized for Tando.
    """
    roles = {r.lower() for r in extract_claim_roles(claims, client_id)}
    prefix = role_prefix.lower()
    for role in ROLE_PRIORITY:
        if f"{prefix}{role}" in roles:
            return role
    # Also accept bare role names ONLY when scoped directly under resource_access[client_id]
    resource_access = claims.get("resource_access")
    if isinstance(resource_access, dict) and client_id:
        scoped = resource_access.get(client_id)
        if isinstance(scoped, dict):
            scoped_roles = {str(r).lower() for r in scoped.get("roles", []) if r}
            for role in ROLE_PRIORITY:
                if role in scoped_roles:
                    return role
    return None
