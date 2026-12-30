-- Tando Phase 1 PostgreSQL schema (database: tando_platform)
-- Safe to run repeatedly (idempotent IF NOT EXISTS statements).

CREATE TABLE IF NOT EXISTS workspaces (
    id              BIGSERIAL PRIMARY KEY,
    slug            TEXT UNIQUE NOT NULL,
    name            TEXT NOT NULL,
    environment     TEXT NOT NULL DEFAULT 'prod',
    retention_days  INT NOT NULL DEFAULT 30,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO workspaces (slug, name, environment, retention_days)
VALUES ('default', 'Default Workspace', 'prod', 30)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
    id              BIGSERIAL PRIMARY KEY,
    email           TEXT UNIQUE NOT NULL,
    display_name    TEXT NOT NULL DEFAULT '',
    password_hash   TEXT,
    oidc_sub        TEXT UNIQUE,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at   TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id    BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role            TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
    PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE IF NOT EXISTS ingest_api_keys (
    id              BIGSERIAL PRIMARY KEY,
    workspace_id    BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    key_prefix      TEXT NOT NULL,
    key_hash        TEXT NOT NULL UNIQUE,
    scopes          TEXT[] NOT NULL DEFAULT ARRAY['traces','metrics','logs'],
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS monitors (
    id              BIGSERIAL PRIMARY KEY,
    workspace_id    BIGINT NOT NULL REFERENCES workspaces(id),
    name            TEXT NOT NULL,
    kind            TEXT NOT NULL,
    config          JSONB NOT NULL DEFAULT '{}'::jsonb,
    comparator      TEXT NOT NULL DEFAULT '>',
    threshold       DOUBLE PRECISION NOT NULL,
    window_minutes  INT NOT NULL DEFAULT 5,
    severity        TEXT NOT NULL DEFAULT 'high',
    service         TEXT NOT NULL DEFAULT '',
    webhook_url     TEXT NOT NULL DEFAULT '',
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    state           TEXT NOT NULL DEFAULT 'unknown',
    last_value      DOUBLE PRECISION,
    last_eval_at    TIMESTAMPTZ,
    last_error      TEXT NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_monitors_ws ON monitors(workspace_id, enabled);

CREATE TABLE IF NOT EXISTS incidents (
    id              BIGSERIAL PRIMARY KEY,
    workspace_id    BIGINT NOT NULL REFERENCES workspaces(id),
    fingerprint     TEXT NOT NULL,
    title           TEXT NOT NULL,
    service         TEXT NOT NULL DEFAULT '',
    severity        TEXT NOT NULL DEFAULT 'high',
    status          TEXT NOT NULL DEFAULT 'open',
    assignee        TEXT NOT NULL DEFAULT '',
    description     TEXT NOT NULL DEFAULT '',
    alert_count     INT NOT NULL DEFAULT 0,
    active_monitors JSONB NOT NULL DEFAULT '[]'::jsonb,
    rca             TEXT NOT NULL DEFAULT '',
    opened_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    acknowledged_at TIMESTAMPTZ,
    resolved_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_incidents_ws_fp_status ON incidents(workspace_id, fingerprint, status);

CREATE TABLE IF NOT EXISTS events (
    id              BIGSERIAL PRIMARY KEY,
    workspace_id    BIGINT NOT NULL REFERENCES workspaces(id),
    ts              TIMESTAMPTZ NOT NULL DEFAULT now(),
    source          TEXT NOT NULL,
    type            TEXT NOT NULL,
    severity        TEXT NOT NULL DEFAULT 'info',
    service         TEXT NOT NULL DEFAULT '',
    title           TEXT NOT NULL,
    message         TEXT NOT NULL DEFAULT '',
    incident_id     BIGINT REFERENCES incidents(id) ON DELETE SET NULL,
    monitor_id      BIGINT REFERENCES monitors(id) ON DELETE SET NULL,
    data            JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_events_ws_ts ON events(workspace_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_events_incident ON events(incident_id);

CREATE TABLE IF NOT EXISTS slos (
    id              BIGSERIAL PRIMARY KEY,
    workspace_id    BIGINT NOT NULL REFERENCES workspaces(id),
    name            TEXT NOT NULL,
    service         TEXT NOT NULL,
    span_name       TEXT NOT NULL DEFAULT '',
    sli             TEXT NOT NULL DEFAULT 'availability',
    target          DOUBLE PRECISION NOT NULL,
    latency_ms      DOUBLE PRECISION NOT NULL DEFAULT 0,
    window_days     INT NOT NULL DEFAULT 7,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_slos_ws ON slos(workspace_id);

CREATE TABLE IF NOT EXISTS synthetics (
    id               BIGSERIAL PRIMARY KEY,
    workspace_id     BIGINT NOT NULL REFERENCES workspaces(id),
    name             TEXT NOT NULL,
    url              TEXT NOT NULL,
    method           TEXT NOT NULL DEFAULT 'GET',
    expected_status  INT NOT NULL DEFAULT 200,
    body_contains    TEXT NOT NULL DEFAULT '',
    timeout_seconds  DOUBLE PRECISION NOT NULL DEFAULT 10,
    interval_seconds INT NOT NULL DEFAULT 60,
    service          TEXT NOT NULL DEFAULT '',
    enabled          BOOLEAN NOT NULL DEFAULT TRUE,
    last_run_at      TIMESTAMPTZ,
    last_ok          BOOLEAN,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_synthetics_ws ON synthetics(workspace_id, enabled);

CREATE TABLE IF NOT EXISTS synthetic_results (
    id              BIGSERIAL PRIMARY KEY,
    check_id        BIGINT NOT NULL REFERENCES synthetics(id) ON DELETE CASCADE,
    ts              TIMESTAMPTZ NOT NULL DEFAULT now(),
    ok              BOOLEAN NOT NULL,
    status_code     INT,
    latency_ms      DOUBLE PRECISION,
    error           TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_synth_results_check_ts ON synthetic_results(check_id, ts DESC);

CREATE TABLE IF NOT EXISTS insights (
    id                 BIGSERIAL PRIMARY KEY,
    workspace_id       BIGINT NOT NULL REFERENCES workspaces(id),
    fingerprint        TEXT NOT NULL,
    kind               TEXT NOT NULL,
    category           TEXT NOT NULL,
    severity           TEXT NOT NULL,
    service            TEXT NOT NULL DEFAULT '',
    metric             TEXT NOT NULL DEFAULT '',
    unit               TEXT NOT NULL DEFAULT '',
    title              TEXT NOT NULL,
    summary            TEXT NOT NULL DEFAULT '',
    start_ts           TIMESTAMPTZ NOT NULL,
    end_ts             TIMESTAMPTZ NOT NULL,
    ongoing            BOOLEAN NOT NULL DEFAULT FALSE,
    baseline           DOUBLE PRECISION,
    peak               DOUBLE PRECISION,
    data               JSONB NOT NULL DEFAULT '{}'::jsonb,
    state              TEXT NOT NULL DEFAULT 'open',
    incident_id        BIGINT REFERENCES incidents(id) ON DELETE SET NULL,
    explanation        TEXT NOT NULL DEFAULT '',
    explanation_engine TEXT NOT NULL DEFAULT '',
    detected_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_insights_ws_fp_end ON insights(workspace_id, fingerprint, end_ts DESC);

CREATE TABLE IF NOT EXISTS audit (
    id              BIGSERIAL PRIMARY KEY,
    workspace_id    BIGINT,
    ts              TIMESTAMPTZ NOT NULL DEFAULT now(),
    username        TEXT NOT NULL,
    role            TEXT NOT NULL,
    method          TEXT NOT NULL,
    path            TEXT NOT NULL,
    status          INT NOT NULL,
    address         TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit(ts DESC);
