-- Countries, hierarchical areas (map-ready), authentication, multi-role users.
-- Plain lat/lng + bounding boxes are used so no PostGIS superuser install is needed.
-- PostGIS can be layered on later by adding a geometry column to countries/areas.

CREATE TYPE area_type AS ENUM ('province', 'city', 'suburb', 'township', 'village');

CREATE TABLE countries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  iso2            char(2) NOT NULL UNIQUE,
  iso3            char(3) NOT NULL UNIQUE,
  name            varchar NOT NULL,
  flag_emoji      varchar(16) NOT NULL,
  dial_code       varchar(8) NOT NULL,
  currency_code   char(3) NOT NULL,
  currency_symbol varchar(8) NOT NULL,
  currency_name   varchar NOT NULL,
  center_lat      numeric(9,6) CHECK (center_lat BETWEEN -90 AND 90),
  center_lng      numeric(9,6) CHECK (center_lng BETWEEN -180 AND 180),
  min_lat         numeric(9,6),
  min_lng         numeric(9,6),
  max_lat         numeric(9,6),
  max_lng         numeric(9,6),
  default_zoom    smallint NOT NULL DEFAULT 5,
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamp DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE areas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_id  uuid NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
  parent_id   uuid REFERENCES areas(id) ON DELETE CASCADE,
  type        area_type NOT NULL,
  name        varchar NOT NULL,
  slug        varchar NOT NULL,
  lat         numeric(9,6) CHECK (lat BETWEEN -90 AND 90),
  lng         numeric(9,6) CHECK (lng BETWEEN -180 AND 180),
  min_lat     numeric(9,6),
  min_lng     numeric(9,6),
  max_lat     numeric(9,6),
  max_lng     numeric(9,6),
  default_zoom smallint,
  external_ref varchar,            -- e.g. OSM / GeoNames id for later geometry import
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX areas_unique_slug
  ON areas (country_id, COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), slug);
CREATE INDEX areas_parent_idx ON areas (parent_id);
CREATE INDEX areas_country_type_idx ON areas (country_id, type);
CREATE INDEX areas_name_idx ON areas (lower(name));
CREATE INDEX areas_latlng_idx ON areas (lat, lng);

-- Users: support email/password and phone OTP, several roles, home location.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users
  ADD COLUMN password_hash     varchar,
  ADD COLUMN phone_verified_at timestamp,
  ADD COLUMN email_verified_at timestamp,
  ADD COLUMN is_active         boolean NOT NULL DEFAULT true,
  ADD COLUMN last_login_at     timestamp,
  ADD COLUMN country_id        uuid REFERENCES countries(id) ON DELETE SET NULL,
  ADD COLUMN home_area_id      uuid REFERENCES areas(id) ON DELETE SET NULL;

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role    user_role NOT NULL,
  PRIMARY KEY (user_id, role)
);
INSERT INTO user_roles (user_id, role) SELECT id, role FROM users ON CONFLICT DO NOTHING;

CREATE TABLE auth_otps (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone       varchar NOT NULL,
  code_hash   varchar NOT NULL,
  expires_at  timestamp NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  consumed_at timestamp,
  created_at  timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX auth_otps_phone_idx ON auth_otps (phone, created_at DESC);

CREATE TABLE refresh_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash varchar NOT NULL UNIQUE,
  device     varchar,
  expires_at timestamp NOT NULL,
  revoked_at timestamp,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);

-- Link existing free-text places to areas and add map coordinates.
ALTER TABLE trips
  ADD COLUMN origin_area_id      uuid REFERENCES areas(id) ON DELETE SET NULL,
  ADD COLUMN destination_area_id uuid REFERENCES areas(id) ON DELETE SET NULL,
  ADD COLUMN origin_lat          numeric(9,6),
  ADD COLUMN origin_lng          numeric(9,6),
  ADD COLUMN destination_lat     numeric(9,6),
  ADD COLUMN destination_lng     numeric(9,6);

ALTER TABLE bus_routes
  ADD COLUMN origin_area_id      uuid REFERENCES areas(id) ON DELETE SET NULL,
  ADD COLUMN destination_area_id uuid REFERENCES areas(id) ON DELETE SET NULL,
  ADD COLUMN origin_lat          numeric(9,6),
  ADD COLUMN origin_lng          numeric(9,6),
  ADD COLUMN destination_lat     numeric(9,6),
  ADD COLUMN destination_lng     numeric(9,6);

ALTER TABLE bakkie_listings
  ADD COLUMN base_area_id uuid REFERENCES areas(id) ON DELETE SET NULL,
  ADD COLUMN base_lat     numeric(9,6),
  ADD COLUMN base_lng     numeric(9,6);

ALTER TABLE driver_locations
  ADD COLUMN area_id uuid REFERENCES areas(id) ON DELETE SET NULL,
  ADD COLUMN heading numeric(5,2),
  ADD COLUMN speed_kmh numeric(6,2);
CREATE INDEX driver_locations_latlng_idx ON driver_locations (current_lat, current_lng);

CREATE TABLE driver_areas (
  driver_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  area_id   uuid NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  PRIMARY KEY (driver_id, area_id)
);
