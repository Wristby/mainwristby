CREATE TABLE IF NOT EXISTS chrono24_listings (
  id SERIAL PRIMARY KEY,
  url TEXT NOT NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  alert_after_days INTEGER NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  reference TEXT NOT NULL DEFAULT '',
  price_text TEXT NOT NULL DEFAULT '',
  scope_of_delivery TEXT NOT NULL DEFAULT '',
  box_included BOOLEAN,
  papers_included BOOLEAN,
  scrape_status TEXT NOT NULL DEFAULT 'failed',
  scrape_error TEXT,
  alerted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chrono24_listings_alert_after_days_check
    CHECK (alert_after_days BETWEEN 1 AND 3650),
  CONSTRAINT chrono24_listings_scrape_status_check
    CHECK (scrape_status IN ('success', 'partial', 'failed', 'manual'))
);

CREATE UNIQUE INDEX IF NOT EXISTS chrono24_listings_url_unique
  ON chrono24_listings (url);
CREATE INDEX IF NOT EXISTS chrono24_listings_added_at_idx
  ON chrono24_listings (added_at DESC);
CREATE INDEX IF NOT EXISTS chrono24_listings_alerted_at_idx
  ON chrono24_listings (alerted_at);
