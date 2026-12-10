-- Bakie Courier parcels: a waybill per parcel and a tracking history of status events.
CREATE TABLE parcels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  waybill varchar(12) NOT NULL UNIQUE,
  sender_id uuid REFERENCES users(id) ON DELETE SET NULL,
  sender_name varchar(120) NOT NULL,
  sender_phone varchar(32) NOT NULL,
  recipient_name varchar(120) NOT NULL,
  recipient_phone varchar(32) NOT NULL,
  origin_town varchar(60) NOT NULL,
  destination_town varchar(60) NOT NULL,
  pickup_address varchar(200) NOT NULL,
  delivery_address varchar(200) NOT NULL,
  description varchar(200),
  weight_kg numeric(6,2) NOT NULL CHECK (weight_kg > 0),
  service varchar(16) NOT NULL CHECK (service IN ('same_day', 'next_day', 'economy')),
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  status varchar(20) NOT NULL DEFAULT 'booked'
    CHECK (status IN ('booked', 'collected', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled')),
  driver_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX parcels_sender_idx ON parcels (sender_id, created_at DESC);
CREATE INDEX parcels_phone_idx ON parcels (sender_phone);
CREATE INDEX parcels_status_idx ON parcels (status, created_at DESC);

CREATE TABLE parcel_events (
  id bigserial PRIMARY KEY,
  parcel_id uuid NOT NULL REFERENCES parcels(id) ON DELETE CASCADE,
  status varchar(20) NOT NULL,
  note varchar(200),
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX parcel_events_parcel_idx ON parcel_events (parcel_id, created_at);
