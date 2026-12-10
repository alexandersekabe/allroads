-- Overview only. The source of truth is services/api/db/migrations (run: npm run migrate; npm run seed).
countries(iso2 UQ, iso3, name, flag_emoji, dial_code, currency_code/symbol/name, center_lat/lng, bbox, default_zoom)
 └─< areas(parent_id self-ref, type[province|city|suburb|township|village], name, slug, lat/lng, bbox, default_zoom)

users(id, full_name, email UQ null, phone_number UQ, password_hash, phone_verified_at, is_active, country_id, home_area_id)
 ├─< user_roles(role: passenger|driver|admin)
 ├─< refresh_tokens(token_hash, expires_at, revoked_at)      auth_otps(phone, code_hash, expires_at, attempts)
 ├─< driver_areas(area_id)
 ├─< vehicles(driver_id, type, make, model, license_plate UQ, capacity, is_active)
 ├─< subscriptions(driver_id, start/end_date, status[sub_status], payment_interval)
 ├─1 driver_locations(driver_id UQ, lat, lng, area_id, heading, speed_kmh, route_name, updated_at)
 ├─1 bakkie_listings(driver_id UQ, bakkie_type, load_capacity_kg, base_location, base_area_id, base_lat/lng, contact_number, is_available)
 ├─< trips(passenger_id, assigned_driver_id, vehicle_class, origin, destination, origin/destination_area_id + lat/lng, scheduled_time, status)
 │     └─< trip_bids(trip_id, driver_id, proposed_fare)  UQ(trip_id, driver_id)
bus_routes(route_name, origin_terminal, destination_terminal, origin/destination_area_id + lat/lng, base_fare)
 └─< bus_schedules(route_id, departure_time, arrival_time_estimated, days_of_week)

