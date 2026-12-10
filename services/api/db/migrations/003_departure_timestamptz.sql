-- Departures are absolute moments; store them with a time zone so clients in any zone agree.
ALTER TABLE published_trips ALTER COLUMN departure_time TYPE timestamptz;
