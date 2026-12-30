"""Offline unit tests for Keycloak OIDC helpers and SQL dual-backend translation."""
from __future__ import annotations

import base64
import hashlib
import unittest
from urllib.parse import parse_qs, urlparse

from oidc import build_authorization_url, generate_pkce_pair, map_keycloak_role
from sql_compat import is_postgres_backend, qmark_to_pyformat


class OidcHelperTests(unittest.TestCase):
    def test_pkce_s256_matches_rfc7636(self):
        verifier, challenge = generate_pkce_pair()
        expected = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).rstrip(b"=").decode("ascii")
        self.assertEqual(challenge, expected)
        self.assertNotIn("=", challenge)

    def test_build_authorization_url(self):
        url = build_authorization_url(
            issuer_url="https://sso.example.com/realms/ioh/",
            client_id="tando-portal",
            redirect_uri="https://tando.iohtechco.com/api/auth/oidc/callback",
            state="state123",
            code_challenge="chal456",
        )
        parsed = urlparse(url)
        qs = parse_qs(parsed.query)
        self.assertEqual(parsed.path, "/realms/ioh/protocol/openid-connect/auth")
        self.assertEqual(qs["code_challenge_method"], ["S256"])
        self.assertEqual(qs["client_id"], ["tando-portal"])
        self.assertEqual(qs["state"], ["state123"])

    def test_explicit_role_mapping_denies_bare_realm_membership(self):
        # User has general realm roles like 'editor' or 'default-roles-ioh' but NO tando_* role
        claims = {"realm_access": {"roles": ["default-roles-ioh", "editor", "admin"]}}
        self.assertIsNone(map_keycloak_role(claims, "tando-portal", "tando_"))

    def test_role_priority_prefers_highest_explicit_role(self):
        claims = {"realm_access": {"roles": ["tando_viewer", "tando_editor"]}}
        self.assertEqual(map_keycloak_role(claims, "tando-portal", "tando_"), "editor")
        claims2 = {"realm_access": {"roles": ["tando_viewer", "tando_admin"]}}
        self.assertEqual(map_keycloak_role(claims2, "tando-portal", "tando_"), "admin")

    def test_scoped_client_resource_access_roles_allowed(self):
        claims = {"resource_access": {"tando-portal": {"roles": ["viewer"]}}}
        self.assertEqual(map_keycloak_role(claims, "tando-portal", "tando_"), "viewer")
        # Different client role must NOT grant Tando access
        other = {"resource_access": {"ranu-portal": {"roles": ["admin"]}}}
        self.assertIsNone(map_keycloak_role(other, "tando-portal", "tando_"))


class SqlCompatTests(unittest.TestCase):
    def test_qmark_to_pyformat_ignores_quoted_question_marks(self):
        sql = "SELECT * FROM events WHERE service = ? AND message != 'why?' AND note = 'it''s ?' AND id = ?"
        converted = qmark_to_pyformat(sql)
        self.assertEqual(
            converted,
            "SELECT * FROM events WHERE service = %s AND message != 'why?' AND note = 'it''s ?' AND id = %s",
        )

    def test_is_postgres_backend(self):
        self.assertTrue(is_postgres_backend("postgres"))
        self.assertTrue(is_postgres_backend(" Postgres "))
        self.assertFalse(is_postgres_backend("sqlite"))


if __name__ == "__main__":
    unittest.main()
