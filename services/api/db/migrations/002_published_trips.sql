-- Planned trips published by drivers/operators (taxi, maxi taxi, bus, bakkie) that passengers can search.
CREATE TABLE published_trips (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_type        vehicle_type NOT NULL,
  origin_area_id      uuid NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
  destination_area_id uuid NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
  origin_note         varchar,            -- e.g. pickup point / rank
  destination_note    varchar,
  departure_time      timestamp NOT NULL,
  seats_available     integer CHECK (seats_available >= 0),
  price               numeric(12,2) NOT NULL CHECK (price >= 0),
  notes               varchar,
  status              varchar NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled', 'completed')),
  created_at          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (origin_area_id <> destination_area_id)
);
CREATE INDEX published_trips_route_idx ON published_trips (origin_area_id, destination_area_id, departure_time);
CREATE INDEX published_trips_departure_idx ON published_trips (departure_time);
CREATE INDEX published_trips_driver_idx ON published_trips (driver_id);
