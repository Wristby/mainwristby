ALTER TABLE chrono24_listings
  ADD COLUMN expected_resale_price_cents INTEGER;

ALTER TABLE chrono24_listings
  ADD CONSTRAINT chrono24_listings_expected_resale_price_check
  CHECK (
    expected_resale_price_cents IS NULL
    OR expected_resale_price_cents > 0
  );
