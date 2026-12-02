ALTER TABLE chrono24_listings
  ADD COLUMN IF NOT EXISTS listing_date TIMESTAMPTZ;

UPDATE chrono24_listings
SET listing_date = added_at
WHERE listing_date IS NULL;

ALTER TABLE chrono24_listings
  ALTER COLUMN listing_date SET DEFAULT NOW(),
  ALTER COLUMN listing_date SET NOT NULL;

CREATE INDEX IF NOT EXISTS chrono24_listings_listing_date_idx
  ON chrono24_listings (listing_date);
