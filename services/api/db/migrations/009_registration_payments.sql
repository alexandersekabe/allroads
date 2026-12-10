-- Registering a vehicle makes a user a driver or owner; the registration fee is recorded here (currently R0.00).
CREATE TABLE registration_payments (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('driver', 'owner')),
  amount numeric(10,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'ZAR',
  reference text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX registration_payments_user_idx ON registration_payments (user_id);
