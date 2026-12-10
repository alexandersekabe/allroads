-- Fleet owners: vehicles belong to an owner (who may also be the driver), trips record which vehicle ran them,
-- completed trips carry passengers so revenue = price * passengers, and owners log deductible expenses.
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'owner';

ALTER TABLE vehicles ADD COLUMN owner_id uuid REFERENCES users(id) ON DELETE SET NULL;
UPDATE vehicles SET owner_id = driver_id;
CREATE INDEX vehicles_owner_idx ON vehicles (owner_id);

ALTER TABLE published_trips
  ADD COLUMN vehicle_id uuid REFERENCES vehicles(id) ON DELETE SET NULL,
  ADD COLUMN passengers integer CHECK (passengers >= 0),
  ADD COLUMN completed_at timestamptz;
UPDATE published_trips t SET vehicle_id = (
  SELECT v.id FROM vehicles v WHERE v.driver_id = t.driver_id AND v.is_active ORDER BY v.id LIMIT 1);
CREATE INDEX published_trips_vehicle_idx ON published_trips (vehicle_id);

CREATE TABLE expenses (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id     uuid REFERENCES vehicles(id) ON DELETE SET NULL, -- NULL = general fleet expense
  category       varchar NOT NULL CHECK (category IN
    ('fuel','maintenance','tyres','insurance','licensing','tracking','tolls','finance','wages','parking','admin','other')),
  amount         numeric(12,2) NOT NULL CHECK (amount > 0),
  incurred_on    date NOT NULL,
  description    varchar,
  tax_deductible boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX expenses_owner_date_idx ON expenses (owner_id, incurred_on);
