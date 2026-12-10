-- Fleet dashboard: asset cost for wear-and-tear (depreciation), kilometres per trip and odometer readings.
ALTER TABLE vehicles
  ADD COLUMN purchase_price   numeric(12,2) CHECK (purchase_price >= 0),
  ADD COLUMN purchase_date    date,
  ADD COLUMN wear_tear_years  smallint NOT NULL DEFAULT 5 CHECK (wear_tear_years BETWEEN 1 AND 20);

ALTER TABLE published_trips ADD COLUMN distance_km numeric(8,1) CHECK (distance_km >= 0);

CREATE TABLE odometer_readings (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id  uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  reading_km  integer NOT NULL CHECK (reading_km >= 0),
  read_on     date NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX odometer_vehicle_date_idx ON odometer_readings (vehicle_id, read_on);
