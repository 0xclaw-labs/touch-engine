-- V2 UI alignment: storefront presentation settings & per-touchpoint daily hit stats.
ALTER TABLE storefront_versions ADD COLUMN presentation_json TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS touchpoint_daily_stats (
    alias_id   TEXT NOT NULL REFERENCES touchpoint_aliases(id),
    tenant_id  TEXT NOT NULL REFERENCES tenants(id),
    day        TEXT NOT NULL,
    hits       INTEGER NOT NULL DEFAULT 0 CHECK (hits >= 0),
    updated_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (alias_id, day)
);

CREATE INDEX IF NOT EXISTS idx_touchpoint_daily_stats_tenant_day
    ON touchpoint_daily_stats(tenant_id, day);
