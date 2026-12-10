const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cors());
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be set (see .env.example).');
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const auth = require('./auth')(pool);
const { requireAuth, requireRole } = auth;
app.use('/api/auth', auth.router);
app.use('/api', require('./areas')(pool, auth));
app.use('/api', require('./published-trips')(pool, auth, checkDriverSubscription));
app.use('/api', require('./bookings')(pool, auth));
app.use('/api/admin', require('./admin')(pool, auth));
app.use('/api/owner', require('./owner')(pool, auth));
app.use('/api/courier', require('./parcels')(pool, auth));
app.use('/api/courier', require('./courier')(pool, auth));

/**
 * MIDDLEWARE: Check Driver Subscription (runs after requireAuth + requireRole('driver'))
 */
async function checkDriverSubscription(req, res, next) {
  try {
    const queryText = `
      SELECT status, end_date FROM subscriptions 
      WHERE driver_id = $1 ORDER BY end_date DESC LIMIT 1;
    `;
    const result = await pool.query(queryText, [req.user.id]);
    if (result.rows.length === 0) {
      return res.status(403).json({ error: 'Access Denied: No subscription found.' });
    }
    const sub = result.rows[0];
    const today = new Date();
    const expiryDate = new Date(sub.end_date);
    if (sub.status !== 'active' || expiryDate < today) {
      return res.status(403).json({ error: 'Access Denied: Subscription expired.' });
    }
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal database auth error.' });
  }
}

/**
 * 🚗 PASSENGER ROUTE: Publish a New Taxi Request
 */
app.post('/api/trips/new', requireAuth, async (req, res) => {
  const { origin, destination, scheduled_time, vehicle_class,
    origin_area_id, destination_area_id, origin_lat, origin_lng, destination_lat, destination_lng } = req.body;
  if (!origin || !destination) {
    return res.status(400).json({ error: 'Origin and destination are required.' });
  }
  try {
    const queryText = `
      INSERT INTO trips (passenger_id, vehicle_class, origin, destination, scheduled_time, status,
        origin_area_id, destination_area_id, origin_lat, origin_lng, destination_lat, destination_lng)
      VALUES ($1, $2, $3, $4, $5, 'open', $6, $7, $8, $9, $10, $11)
      RETURNING id, origin, destination, status;
    `;
    const timeVal = scheduled_time || new Date();
    const result = await pool.query(queryText, [req.user.id, vehicle_class || 'taxi', origin, destination, timeVal,
      origin_area_id || null, destination_area_id || null,
      origin_lat ?? null, origin_lng ?? null, destination_lat ?? null, destination_lng ?? null]);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (['23503', '23514', '22P02', '22003'].includes(err.code)) {
      return res.status(400).json({ error: 'Invalid area or coordinates.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to create trip inquiry.' });
  }
});

/**
 * 🚗 DRIVER ROUTE: Fetch Open Bidding Inquiries
 */
app.get('/api/trips/open', requireAuth, requireRole('driver'), checkDriverSubscription, async (req, res) => {
  try {
    const queryText = `
      SELECT id, origin, destination, scheduled_time, origin_area_id, destination_area_id,
        origin_lat::float8 AS origin_lat, origin_lng::float8 AS origin_lng,
        destination_lat::float8 AS destination_lat, destination_lng::float8 AS destination_lng FROM trips 
      WHERE vehicle_class = 'taxi' AND status = 'open' ORDER BY created_at DESC;
    `;
    const openTrips = await pool.query(queryText);
    res.json(openTrips.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch open inquiries.' });
  }
});

/**
 * 🚐 MAXI TAXI: Update Live GPS Location
 */
app.post('/api/locations/update', requireAuth, requireRole('driver'), checkDriverSubscription, async (req, res) => {
  const { lat, lng, route_name, area_id, heading, speed_kmh } = req.body;
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || lat === null || lng === null
    || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ error: 'Valid coordinates required.' });
  }
  try {
    const queryText = `
      INSERT INTO driver_locations (driver_id, current_lat, current_lng, route_name, area_id, heading, speed_kmh, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      ON CONFLICT (driver_id) DO UPDATE SET 
        current_lat = EXCLUDED.current_lat, current_lng = EXCLUDED.current_lng, route_name = EXCLUDED.route_name,
        area_id = EXCLUDED.area_id, heading = EXCLUDED.heading, speed_kmh = EXCLUDED.speed_kmh, updated_at = CURRENT_TIMESTAMP;
    `;
    await pool.query(queryText, [req.user.id, lat, lng, route_name || null, area_id || null, heading ?? null, speed_kmh ?? null]);
    res.json({ success: true, message: 'Location updated.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update location.' });
  }
});

/**
 * 🚐 MAXI TAXI: Fetch Nearby Broadcasts
 */
app.get('/api/locations/nearby', async (req, res) => {
  const { route, lat, lng, radius_km } = req.query;
  try {
    let queryText = `SELECT current_lat::float8 AS current_lat, current_lng::float8 AS current_lng, route_name, area_id,
      heading, speed_kmh, updated_at FROM driver_locations WHERE updated_at >= NOW() - INTERVAL '5 minutes'`;
    const params = [];
    if (route) {
      params.push(route);
      queryText += ` AND route_name = $${params.length}`;
    }
    // Optional map viewport filter: units within radius_km (default 10) of a point.
    if (lat !== undefined && lng !== undefined) {
      const la = Number(lat), lo = Number(lng), r = Math.min(Number(radius_km) || 10, 200);
      if (!Number.isFinite(la) || !Number.isFinite(lo)) return res.status(400).json({ error: 'Invalid lat/lng.' });
      const dLat = r / 111, dLng = r / (111 * Math.max(Math.cos((la * Math.PI) / 180), 0.01));
      params.push(la - dLat, la + dLat, lo - dLng, lo + dLng);
      const n = params.length;
      queryText += ` AND current_lat BETWEEN $${n - 3} AND $${n - 2} AND current_lng BETWEEN $${n - 1} AND $${n}`;
    }
    const result = await pool.query(queryText, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch nearby units.' });
  }
});

/**
 * 🚌 COMMERCIAL BUS: Fetch Timetables
 */
app.get('/api/bus/schedules', async (req, res) => {
  const { origin, destination } = req.query;
  if (!origin || !destination) {
    return res.status(400).json({ error: 'Origin and destination hubs required.' });
  }
  try {
    const queryText = `
      SELECT r.route_name, r.origin_terminal, r.destination_terminal, r.base_fare, s.departure_time, s.arrival_time_estimated
      FROM bus_schedules s JOIN bus_routes r ON s.route_id = r.id
      WHERE LOWER(r.origin_terminal) LIKE LOWER($1) AND LOWER(r.destination_terminal) LIKE LOWER($2) ORDER BY s.departure_time ASC;
    `;
    const result = await pool.query(queryText, [`%${origin}%`, `%${destination}%`]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to lookup bus timetables.' });
  }
});

/**
 * 🛻 BAKKIE HAULAGE: Fetch Active Directory Listings
 */
app.get('/api/bakkies/directory', async (req, res) => {
  const { location } = req.query;
  try {
    let queryText = `
      SELECT bl.id, u.full_name as driver_name, bl.bakkie_type, bl.load_capacity_kg, bl.base_location, bl.contact_number
      FROM bakkie_listings bl JOIN users u ON bl.driver_id = u.id JOIN subscriptions s ON u.id = s.driver_id
      WHERE bl.is_available = true AND s.status = 'active' AND s.end_date >= CURRENT_DATE
    `;
    const params = [];
    if (location) {
      queryText += ` AND LOWER(bl.base_location) LIKE LOWER($1)`;
      params.push(`%${location}%`);
    }
    const result = await pool.query(queryText, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load directory.' });
  }
});

/**
 * 💳 DRIVER BILLING: Register & Activate Membership Plan
 */
const REGISTRATION_FEE = { amount: 0, currency: 'ZAR', symbol: 'R' };
app.get('/api/registration-fee', (req, res) => res.json(REGISTRATION_FEE));

app.post('/api/drivers/register-subscription', requireAuth, async (req, res) => {
  const { vehicle_type, vehicle_details, license_plate, capacity, payment_interval, payment_accepted } = req.body;
  if (!vehicle_type || !String(license_plate || '').trim() || !['monthly', 'yearly'].includes(payment_interval)) {
    return res.status(400).json({ error: 'Mandatory information missing.' });
  }
  if (payment_accepted !== true) return res.status(402).json({ error: 'Please complete the registration payment.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const driverId = req.user.id;
    await client.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'driver') ON CONFLICT DO NOTHING`, [driverId]);

    const vehicleQuery = `INSERT INTO vehicles (driver_id, owner_id, type, make, license_plate, capacity, is_active) VALUES ($1, $1, $2, $3, $4, $5, true);`;
    await client.query(vehicleQuery, [driverId, vehicle_type, vehicle_details, String(license_plate).trim().toUpperCase(), parseInt(capacity) || 4]);
    await client.query(`INSERT INTO registration_payments (user_id, kind, amount, currency, reference) VALUES ($1, 'driver', $2, $3, $4)`,
      [driverId, REGISTRATION_FEE.amount, REGISTRATION_FEE.currency, `MR-D-${Date.now()}`]);

    const daysToAdd = payment_interval === 'yearly' ? 365 : 30;
    const subscriptionQuery = `INSERT INTO subscriptions (driver_id, start_date, end_date, status, payment_interval) VALUES ($1, CURRENT_DATE, CURRENT_DATE + CAST($2 AS INT), 'active', $3);`;
    await client.query(subscriptionQuery, [driverId, daysToAdd, payment_interval]);

    await client.query('COMMIT');
    res.status(201).json({ success: true, message: 'Subscription processed.', driver_id: driverId });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') return res.status(409).json({ error: 'License plate already registered.' });
    console.error(err);
    res.status(500).json({ error: 'Enrollment transaction failed.' });
  } finally {
    client.release();
  }
});

/**
 * Driver profile: vehicle + latest subscription. 404 when the user is not a driver yet.
 */
app.get('/api/drivers/me', requireAuth, requireRole('driver'), async (req, res) => {
  try {
    const sub = (await pool.query(
      `SELECT status, start_date, end_date, payment_interval FROM subscriptions
       WHERE driver_id = $1 ORDER BY end_date DESC LIMIT 1`, [req.user.id])).rows[0] || null;
    const vehicle = (await pool.query(
      `SELECT type, make, license_plate, capacity FROM vehicles
       WHERE driver_id = $1 AND is_active ORDER BY id LIMIT 1`, [req.user.id])).rows[0] || null;
    const active = Boolean(sub && sub.status === 'active' && new Date(sub.end_date) >= new Date());
    res.json({ subscription: sub && { ...sub, active }, vehicle });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load driver profile.' });
  }
});

// 🛑 ALL NETWORK TRAFFIC LISTENS SAFELY AT THE VERY BOTTOM AT 0.0.0.0
const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`AllRoads Engine running smoothly on port ${PORT}`);
});
