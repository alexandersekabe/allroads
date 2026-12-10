CREATE TABLE courier_driver_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  vehicle_plate varchar(32) NOT NULL,
  vehicle_details varchar(120) NOT NULL,
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE RESTRICT,
  owner_name varchar(120) NOT NULL,
  opted_in_at timestamptz NOT NULL DEFAULT NOW(),
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  owner_consent_verified_at timestamptz,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (status <> 'approved' OR (owner_consent_verified_at IS NOT NULL AND vehicle_id IS NOT NULL))
);

CREATE TABLE courier_driver_routes (
  application_id uuid NOT NULL REFERENCES courier_driver_applications(id) ON DELETE CASCADE,
  origin varchar(120) NOT NULL,
  destination varchar(120) NOT NULL,
  CHECK (lower(origin) <> lower(destination)),
  PRIMARY KEY (application_id, origin, destination)
);

CREATE INDEX courier_applications_status_idx ON courier_driver_applications (status, created_at);
