-- Profile photo (small data URL) and the link from a passenger's bookings/requests to their account.
ALTER TABLE users ADD COLUMN photo_url text;
ALTER TABLE trip_bookings ADD COLUMN user_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE ride_requests ADD COLUMN user_id uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX trip_bookings_user_idx ON trip_bookings (user_id);
CREATE INDEX ride_requests_user_idx ON ride_requests (user_id);
