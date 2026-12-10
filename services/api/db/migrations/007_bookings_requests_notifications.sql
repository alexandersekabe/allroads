-- Passenger bookings on published trips, requests when no trip exists, and in-app notifications.
CREATE TABLE trip_bookings (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id          uuid NOT NULL REFERENCES published_trips(id) ON DELETE CASCADE,
  passenger_name   varchar NOT NULL,
  passenger_phone  varchar NOT NULL,
  seats            integer NOT NULL DEFAULT 1 CHECK (seats BETWEEN 1 AND 50),
  message          varchar,
  status           varchar NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','declined','cancelled')),
  created_at       timestamptz NOT NULL DEFAULT NOW(),
  responded_at     timestamptz
);
CREATE INDEX trip_bookings_trip_idx ON trip_bookings (trip_id, status);

CREATE TABLE ride_requests (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  passenger_name      varchar NOT NULL,
  passenger_phone     varchar NOT NULL,
  vehicle_type        vehicle_type NOT NULL,
  origin_area_id      uuid NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
  destination_area_id uuid NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
  travel_date         date,
  seats               integer NOT NULL DEFAULT 1 CHECK (seats BETWEEN 1 AND 50),
  notes               varchar,
  status              varchar NOT NULL DEFAULT 'open' CHECK (status IN ('open','responded','closed')),
  created_at          timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX ride_requests_open_idx ON ride_requests (status, origin_area_id);

CREATE TABLE ride_request_responses (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id  uuid NOT NULL REFERENCES ride_requests(id) ON DELETE CASCADE,
  driver_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  price       numeric(12,2) CHECK (price >= 0),
  message     varchar,
  created_at  timestamptz NOT NULL DEFAULT NOW(),
  UNIQUE (request_id, driver_id)
);

CREATE TABLE notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        varchar NOT NULL,
  title       varchar NOT NULL,
  body        varchar NOT NULL,
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);
