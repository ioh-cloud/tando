from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # ClickHouse
    clickhouse_host:     str = "clickhouse"
    clickhouse_port:     int = 8123
    clickhouse_user:     str = "default"
    clickhouse_password: str = ""
    clickhouse_database: str = "otel"

    # Gemini API
    gemini_api_key: str = ""

    # App
    debug: bool = False
    portal_username: str = ""
    portal_password: str = ""
    portal_cookie_secure: bool = True
    # Optional read-only account (RBAC "viewer" role)
    portal_viewer_username: str = ""
    portal_viewer_password: str = ""

    # Phase 1 — Dual-flag state & session backends (safe rollback defaults)
    tando_state_backend: str = "sqlite"          # "sqlite" | "postgres"
    tando_postgres_dsn: str = ""                 # postgresql://user:pass@postgres:5432/tando_platform
    tando_session_backend: str = "memory"        # "memory" | "redis"
    tando_redis_url: str = ""                    # redis://redis:6379/0
    tando_redis_prefix: str = "tando:"
    tando_default_workspace_slug: str = "default"

    # Phase 1 — Keycloak OIDC (aligned with Ranu: confidential client + PKCE + MFA)
    tando_local_login_owner_only: bool = False
    keycloak_issuer_url: str = ""
    keycloak_client_id: str = "tando-portal"
    keycloak_client_secret: str = ""
    keycloak_redirect_uri: str = ""
    keycloak_role_prefix: str = "tando_"

    # Platform state (SQLite fallback: monitors, incidents, SLOs, synthetics, audit)
    tando_db_path: str = "/data/tando.db"
    # Background monitor + synthetic check evaluation loop
    tando_evaluator_enabled: bool = True
    tando_evaluator_interval_seconds: int = 60
    # Default Slack-compatible webhook for incident notifications
    alert_webhook_url: str = ""
    # Mask sensitive data (emails, cards, IDs, tokens) in explorer output
    mask_sensitive_data: bool = True

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
