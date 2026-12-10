const express = require('express');
const { sendWhatsApp, normalisePhone } = require('./whatsapp');
const { sendSms } = require('./sms');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RIDE_TYPES = ['taxi', 'maxi_taxi', 'bus', 'bakkie'];
const TZ = 'Africa/Johannesburg';

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const seatsOf = (v) => (v === undefined || v === '' ? 1 : Number(v));

// Public posting is open to guests, so cap it per IP (in memory; fine for a single API instance).
const hits = new Map();
function limited(req, res, next) {
  const now = Date.now();
  const recent = (hits.get(req.ip) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= 10) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  hits.set(req.ip, [...recent, now]);
  next();
}

// Passenger bookings, ride requests and the notifications drivers and owners receive in the app and on WhatsApp.
module.exports = function createBookings(pool, { requireAuth, requireRole }) {
  // Attaches req.user when a valid token is sent; guests and stale tokens just continue anonymously.
  const optionalAuth = (req, res, next) => (req.headers.authorization ? requireAuth(req, { status: () => ({ json: () => next() }) }, next) : next());

  const router = express.Router();
  const fail = (res, err, msg) => { console.error(err); res.status(500).json({ error: msg }); };

  // Stores an in-app notification and tries WhatsApp; a delivery failure never fails the request.
  async function notifyUser(userId, { kind, title, body }) {
    try {
      await pool.query('INSERT INTO notifications (user_id, kind, title, body) VALUES ($1, $2, $3, $4)', [userId, kind, title, body]);
      const phone = (await pool.query('SELECT phone_number FROM users WHERE id = $1', [userId])).rows[0]?.phone_number;
      if (phone) await sendWhatsApp(phone, `MyRoad: ${title}\n${body}`);
    } catch (err) { console.error('notify failed:', err.message); }
  }

  // Passengers may not have an account, so reach them on WhatsApp and fall back to SMS.
  async function notifyPhone(phone, text) {
    try { await sendWhatsApp(phone, `MyRoad: ${text}`); } catch (err) {
      try { await sendSms(normalisePhone(phone) || phone, `MyRoad: ${text}`); } catch (e) { console.error('notify failed:', e.message); }
    }
  }

  const when = (ts) => new Date(ts).toLocaleString('en-ZA', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  router.post('/bookings', limited, optionalAuth, async (req, res) => {
    const name = clean(req.body.name, 80);
    const phone = normalisePhone(req.body.phone);
    const seats = seatsOf(req.body.seats);
    if (!UUID.test(req.body.trip_id || '') || !name || !phone || !Number.isInteger(seats) || seats < 1 || seats > 50) {
      return res.status(400).json({ error: 'Trip, your name, a valid phone number and seats are required.' });
    }
    try {
      const trip = (await pool.query(
        `SELECT t.id, t.driver_id, t.departure_time, t.seats_available, o.name AS origin, d.name AS destination, v.owner_id
         FROM published_trips t JOIN areas o ON o.id = t.origin_area_id JOIN areas d ON d.id = t.destination_area_id
         LEFT JOIN vehicles v ON v.id = t.vehicle_id
         WHERE t.id = $1 AND t.status = 'scheduled' AND t.departure_time >= NOW()`, [req.body.trip_id])).rows[0];
      if (!trip) return res.status(404).json({ error: 'This trip is no longer available.' });
      if (trip.seats_available !== null && seats > trip.seats_available) {
        return res.status(409).json({ error: `Only ${trip.seats_available} seat(s) left on this trip.` });
      }
      const dup = await pool.query(
        `SELECT 1 FROM trip_bookings WHERE trip_id = $1 AND passenger_phone = $2 AND status IN ('pending','confirmed')`, [trip.id, phone]);
      if (dup.rowCount) return res.status(409).json({ error: 'You already have a booking request on this trip.' });
      const { rows } = await pool.query(
        `INSERT INTO trip_bookings (trip_id, passenger_name, passenger_phone,         seats, message, user_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
                [trip.id, name, phone, seats, clean(req.body.message, 200) || null, req.user?.id || null]);
      const msg = {
        kind: 'booking', title: 'New booking request',
        body: `${name} (${phone}) wants ${seats} seat${seats > 1 ? 's' : ''} on ${trip.origin} to ${trip.destination}, ${when(trip.departure_time)}.`,
      };
      for (const id of new Set([trip.driver_id, trip.owner_id].filter(Boolean))) await notifyUser(id, msg);
      res.status(201).json({ id: rows[0].id });
    } catch (err) { fail(res, err, 'Failed to send booking.'); }
  });

  router.post('/ride-requests', limited, optionalAuth, async (req, res) => {
    const { vehicle_type, origin_area_id, destination_area_id, travel_date } = req.body;
    const name = clean(req.body.name, 80);
    const phone = normalisePhone(req.body.phone);
    const seats = seatsOf(req.body.seats);
    if (!RIDE_TYPES.includes(vehicle_type) || !UUID.test(origin_area_id || '') || !UUID.test(destination_area_id || '')
      || origin_area_id === destination_area_id || !name || !phone || !Number.isInteger(seats) || seats < 1 || seats > 50
      || (travel_date && !/^\d{4}-\d{2}-\d{2}$/.test(travel_date))) {
      return res.status(400).json({ error: 'Service, from, to, your name and a valid phone number are required.' });
    }
    try {
      const { rows } = await pool.query(
        `INSERT INTO ride_requests (passenger_name, passenger_phone, vehicle_type, origin_area_id, destination_area_id,         travel_date, seats, notes, user_id)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
                [name, phone, vehicle_type, origin_area_id, destination_area_id, travel_date || null, seats, clean(req.body.notes, 200) || null, req.user?.id || null]);
      const route = (await pool.query(
        `SELECT o.name AS origin, d.name AS destination FROM areas o, areas d WHERE o.id = $1 AND d.id = $2`,
        [origin_area_id, destination_area_id])).rows[0];
      // Drivers who work the origin area (or an area containing / inside it) with a matching vehicle.
      const drivers = (await pool.query(
        `WITH RECURSIVE down AS (SELECT id FROM areas WHERE id = $1 UNION ALL SELECT a.id FROM areas a JOIN down d ON a.parent_id = d.id),
              up AS (SELECT id, parent_id FROM areas WHERE id = $1 UNION ALL SELECT a.id, a.parent_id FROM areas a JOIN up u ON a.id = u.parent_id)
         SELECT DISTINCT da.driver_id FROM driver_areas da
         JOIN vehicles v ON v.driver_id = da.driver_id AND v.is_active AND v.type = $2::vehicle_type
         WHERE da.area_id IN (SELECT id FROM down UNION SELECT id FROM up) LIMIT 30`, [origin_area_id, vehicle_type])).rows;
      const msg = {
        kind: 'ride_request', title: 'New ride request',
        body: `${name} needs a ${vehicle_type.replace('_', ' ')} from ${route.origin} to ${route.destination}${travel_date ? ` on ${travel_date}` : ''} for ${seats}. Open your inbox to respond.`,
      };
      for (const d of drivers) await notifyUser(d.driver_id, msg);
      res.status(201).json({ id: rows[0].id, notified: drivers.length });
    } catch (err) { fail(res, err, 'Failed to send request.'); }
  });

  router.get('/notifications', requireAuth, async (req, res) => {
    try {
      const { rows } = await pool.query(
        'SELECT id, kind, title, body, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [req.user.id]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load notifications.'); }
  });

  router.post('/notifications/read', requireAuth, async (req, res) => {
    try {
      await pool.query('UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL', [req.user.id]);
      res.json({ success: true });
    } catch (err) { fail(res, err, 'Failed to update notifications.'); }
  });

  // The passenger's own history: linked to their account, or booked as a guest with the same phone number.
  const mine = async (req) => {
    const u = (await pool.query('SELECT phone_number FROM users WHERE id = $1', [req.user.id])).rows[0];
    return [req.user.id, normalisePhone(u?.phone_number)];
  };

  router.get('/my/bookings', requireAuth, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT b.id, b.seats, b.status, b.message, b.created_at, t.departure_time, t.price, o.name AS origin_name, d.name AS destination_name,
                u.full_name AS driver_name, u.phone_number AS driver_phone, u.photo_url AS driver_photo, v.type AS vehicle_type
         FROM trip_bookings b JOIN published_trips t ON t.id = b.trip_id
         JOIN areas o ON o.id = t.origin_area_id JOIN areas d ON d.id = t.destination_area_id
         JOIN users u ON u.id = t.driver_id LEFT JOIN vehicles v ON v.id = t.vehicle_id
         WHERE b.user_id = $1 OR b.passenger_phone = $2 ORDER BY t.departure_time DESC LIMIT 100`, await mine(req));
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load your rides.'); }
  });

  router.get('/my/requests', requireAuth, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT r.id, r.vehicle_type, r.travel_date::text AS travel_date, r.seats, r.notes, r.status, r.created_at,
                o.name AS origin_name, d.name AS destination_name,
                COALESCE((SELECT json_agg(json_build_object('driver_name', u.full_name, 'driver_phone', u.phone_number, 'driver_photo', u.photo_url,
                                                            'price', x.price, 'message', x.message, 'created_at', x.created_at) ORDER BY x.created_at)
                          FROM ride_request_responses x JOIN users u ON u.id = x.driver_id WHERE x.request_id = r.id), '[]') AS responses
         FROM ride_requests r JOIN areas o ON o.id = r.origin_area_id JOIN areas d ON d.id = r.destination_area_id
         WHERE r.user_id = $1 OR r.passenger_phone = $2 ORDER BY r.created_at DESC LIMIT 100`, await mine(req));
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load your requests.'); }
  });

  // Photos arrive already shrunk by the app (about 256px) as a data URL.
  router.put('/profile/photo', requireAuth, async (req, res) => {
    const photo = req.body.photo;
    if (photo !== null && !(typeof photo === 'string' && photo.length <= 90000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo))) {
      return res.status(400).json({ error: 'Please choose a smaller JPEG, PNG or WebP image.' });
    }
    try {
      await pool.query('UPDATE users SET photo_url = $2 WHERE id = $1', [req.user.id, photo]);
      res.json({ photo_url: photo });
    } catch (err) { fail(res, err, 'Failed to save photo.'); }
  });

  // Bookings on trips the user drives or whose vehicle they own.
  router.get('/bookings/incoming', requireAuth, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT b.id, b.passenger_name, b.passenger_phone, b.seats, b.message, b.status, b.created_at,
                t.departure_time, o.name AS origin_name, d.name AS destination_name
         FROM trip_bookings b JOIN published_trips t ON t.id = b.trip_id
         JOIN areas o ON o.id = t.origin_area_id JOIN areas d ON d.id = t.destination_area_id
         LEFT JOIN vehicles v ON v.id = t.vehicle_id
         WHERE t.driver_id = $1 OR v.owner_id = $1 ORDER BY b.created_at DESC LIMIT 100`, [req.user.id]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load bookings.'); }
  });

  router.patch('/bookings/:id', requireAuth, async (req, res) => {
    const status = req.body.status;
    if (!UUID.test(req.params.id) || !['confirmed', 'declined'].includes(status)) return res.status(400).json({ error: 'Invalid request.' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const b = (await client.query(
        `SELECT b.id, b.status, b.seats, b.passenger_phone, b.user_id, b.trip_id, t.departure_time, t.seats_available, o.name AS origin, d.name AS destination,
                u.full_name AS driver_name, u.phone_number AS driver_phone
         FROM trip_bookings b JOIN published_trips t ON t.id = b.trip_id
         JOIN areas o ON o.id = t.origin_area_id JOIN areas d ON d.id = t.destination_area_id
         JOIN users u ON u.id = t.driver_id LEFT JOIN vehicles v ON v.id = t.vehicle_id
         WHERE b.id = $1 AND (t.driver_id = $2 OR v.owner_id = $2) FOR UPDATE OF b, t`, [req.params.id, req.user.id])).rows[0];
      if (!b) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Booking not found.' }); }
      if (b.status !== 'pending') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Already answered.' }); }
      if (status === 'confirmed' && b.seats_available !== null) {
        if (b.seats > b.seats_available) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Not enough seats left.' }); }
        await client.query('UPDATE published_trips SET seats_available = seats_available - $2 WHERE id = $1', [b.trip_id, b.seats]);
      }
      await client.query('UPDATE trip_bookings SET status = $2, responded_at = NOW() WHERE id = $1', [b.id, status]);
      await client.query('COMMIT');
      const route = `${b.origin} to ${b.destination}, ${when(b.departure_time)}`;
      const text = status === 'confirmed'
        ? `Your seat is confirmed: ${route}. Driver ${b.driver_name}${b.driver_phone ? `, ${b.driver_phone}` : ''}.`
        : `Sorry, your request for ${route} could not be accommodated. Please search for another trip.`;
      notifyPhone(b.passenger_phone, text);
      if (b.user_id) {
        pool.query('INSERT INTO notifications (user_id, kind, title, body) VALUES ($1, $2, $3, $4)',
          [b.user_id, 'booking_update', status === 'confirmed' ? 'Seat confirmed' : 'Booking declined', text]).catch(() => {});
      }
      res.json({ success: true });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      fail(res, err, 'Failed to update booking.');
    } finally { client.release(); }
  });

  // Open requests for drivers: those near the areas they work, or all if they have not set areas.
  router.get('/ride-requests/open', requireAuth, requireRole('driver'), async (req, res) => {
    try {
      const { rows } = await pool.query(
        `WITH RECURSIVE mine AS (SELECT area_id AS id FROM driver_areas WHERE driver_id = $1),
              down AS (SELECT id FROM mine UNION ALL SELECT a.id FROM areas a JOIN down d ON a.parent_id = d.id),
              up AS (SELECT a.id, a.parent_id FROM areas a JOIN mine m ON m.id = a.id UNION ALL SELECT a.id, a.parent_id FROM areas a JOIN up u ON a.id = u.parent_id),
              near AS (SELECT id FROM down UNION SELECT id FROM up)
         SELECT r.id, r.passenger_name, r.vehicle_type, r.travel_date::text AS travel_date, r.seats, r.notes, r.created_at,
                o.name AS origin_name, d.name AS destination_name,
                EXISTS (SELECT 1 FROM ride_request_responses x WHERE x.request_id = r.id AND x.driver_id = $1) AS responded
         FROM ride_requests r JOIN areas o ON o.id = r.origin_area_id JOIN areas d ON d.id = r.destination_area_id
         WHERE r.status <> 'closed' AND r.created_at > NOW() - INTERVAL '14 days'
           AND (NOT EXISTS (SELECT 1 FROM mine) OR r.origin_area_id IN (SELECT id FROM near))
         ORDER BY r.created_at DESC LIMIT 50`, [req.user.id]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load requests.'); }
  });

  router.post('/ride-requests/:id/respond', requireAuth, requireRole('driver'), async (req, res) => {
    const price = req.body.price === undefined || req.body.price === '' ? null : Number(req.body.price);
    if (!UUID.test(req.params.id) || (price !== null && !(price >= 0))) return res.status(400).json({ error: 'Invalid request.' });
    try {
      const r = (await pool.query(
        `SELECT r.id, r.passenger_phone, r.user_id, o.name AS origin, d.name AS destination, u.full_name AS driver_name, u.phone_number AS driver_phone
         FROM ride_requests r JOIN areas o ON o.id = r.origin_area_id JOIN areas d ON d.id = r.destination_area_id, users u
         WHERE r.id = $1 AND r.status <> 'closed' AND u.id = $2`, [req.params.id, req.user.id])).rows[0];
      if (!r) return res.status(404).json({ error: 'Request not found.' });
      const ins = await pool.query(
        `INSERT INTO ride_request_responses (request_id, driver_id, price, message) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
        [r.id, req.user.id, price, clean(req.body.message, 200) || null]);
      if (!ins.rowCount) return res.status(409).json({ error: 'You already responded.' });
      await pool.query(`UPDATE ride_requests SET status = 'responded' WHERE id = $1 AND status = 'open'`, [r.id]);
      const reply = `Good news! ${r.driver_name}${r.driver_phone ? ` (${r.driver_phone})` : ''} can take you from ${r.origin} to ${r.destination}${price !== null ? ` for R${price}` : ''}.${req.body.message ? ` "${clean(req.body.message, 200)}"` : ''}`;
      notifyPhone(r.passenger_phone, reply);
      if (r.user_id) {
        pool.query('INSERT INTO notifications (user_id, kind, title, body) VALUES ($1, $2, $3, $4)',
          [r.user_id, 'ride_response', 'A driver responded', reply]).catch(() => {});
      }
      res.status(201).json({ success: true });
    } catch (err) { fail(res, err, 'Failed to respond.'); }
  });

  return router;
};
