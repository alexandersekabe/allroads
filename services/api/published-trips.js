const express = require('express');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VEHICLE_TYPES = ['taxi', 'maxi_taxi', 'bus', 'bakkie', 'other'];

// An area matches a search area if it is inside it (suburb of a searched city)
// or contains it (searched a suburb, trip published city to city).
const RELATED = (param) => `(
  SELECT id FROM (
    WITH RECURSIVE down AS (
      SELECT id FROM areas WHERE id = ${param}
      UNION ALL SELECT a.id FROM areas a JOIN down d ON a.parent_id = d.id),
    up AS (
      SELECT id, parent_id FROM areas WHERE id = ${param}
      UNION ALL SELECT a.id, a.parent_id FROM areas a JOIN up u ON a.id = u.parent_id)
    SELECT id FROM down UNION SELECT id FROM up
  ) r)`;

module.exports = function createPublishedTrips(pool, { requireAuth, requireRole }, checkDriverSubscription) {
  const router = express.Router();

  // Public: search planned trips. All filters optional; only future, scheduled trips are returned.
  router.get('/published-trips', async (req, res) => {
    const { origin_area_id, destination_area_id, vehicle_type, date } = req.query;
    for (const id of [origin_area_id, destination_area_id]) {
      if (id && !UUID.test(id)) return res.status(400).json({ error: 'Invalid area id.' });
    }
    if (vehicle_type && !VEHICLE_TYPES.includes(vehicle_type)) return res.status(400).json({ error: 'Invalid vehicle_type.' });
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD.' });
    const limit = Math.min(Number(req.query.limit) || 100, 200);
    try {
      const { rows } = await pool.query(
        `SELECT t.id, t.vehicle_type, t.departure_time, t.seats_available, t.price::float8 AS price, t.notes,
                t.origin_note, t.destination_note,
                t.origin_area_id, o.name AS origin_name, t.destination_area_id, d.name AS destination_name,
                u.full_name AS driver_name, v.make AS vehicle_make,
                c.currency_code, c.currency_symbol, c.flag_emoji
         FROM published_trips t
         JOIN areas o ON o.id = t.origin_area_id
         JOIN areas d ON d.id = t.destination_area_id
         JOIN countries c ON c.id = o.country_id
         JOIN users u ON u.id = t.driver_id
         LEFT JOIN LATERAL (SELECT make FROM vehicles WHERE driver_id = t.driver_id AND is_active ORDER BY id LIMIT 1) v ON true
         WHERE t.status = 'scheduled' AND t.departure_time >= NOW()
           AND ($1::uuid IS NULL OR t.origin_area_id IN ${RELATED('$1::uuid')})
           AND ($2::uuid IS NULL OR t.destination_area_id IN ${RELATED('$2::uuid')})
           AND ($3::vehicle_type IS NULL OR t.vehicle_type = $3::vehicle_type)
           AND ($4::date IS NULL OR t.departure_time::date = $4::date)
         ORDER BY t.departure_time
         LIMIT $5`,
        [origin_area_id || null, destination_area_id || null, vehicle_type || null, date || null, limit]);
      res.json(rows);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to search trips.' });
    }
  });

  // Driver: publish a planned trip.
  router.post('/published-trips', requireAuth, requireRole('driver'), checkDriverSubscription, async (req, res) => {
    const { vehicle_type, origin_area_id, destination_area_id, departure_time, seats_available, price, notes,
      origin_note, destination_note } = req.body;
    if (!VEHICLE_TYPES.includes(vehicle_type) || !UUID.test(origin_area_id || '') || !UUID.test(destination_area_id || '')
      || !departure_time || !Number.isFinite(Number(price))) {
      return res.status(400).json({ error: 'vehicle_type, origin_area_id, destination_area_id, departure_time and price required.' });
    }
    if (new Date(departure_time) <= new Date()) return res.status(400).json({ error: 'Departure must be in the future.' });
    try {
      const { rows } = await pool.query(
        `INSERT INTO published_trips (driver_id, vehicle_id, vehicle_type, origin_area_id, destination_area_id, departure_time,
           seats_available, price, notes, origin_note, destination_note)
         VALUES ($1, (SELECT id FROM vehicles WHERE driver_id = $1 AND is_active ORDER BY id LIMIT 1), $2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [req.user.id, vehicle_type, origin_area_id, destination_area_id, departure_time,
          seats_available ?? null, price, notes || null, origin_note || null, destination_note || null]);
      res.status(201).json(rows[0]);
    } catch (err) {
      if (['23503', '23514', '22P02', '22007', '22008'].includes(err.code)) return res.status(400).json({ error: 'Invalid area, time or price.' });
      console.error(err);
      res.status(500).json({ error: 'Failed to publish trip.' });
    }
  });

  // Driver: own trips (all statuses, newest departure first).
  router.get('/published-trips/mine', requireAuth, requireRole('driver'), async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT t.id, t.vehicle_type, t.departure_time, t.seats_available, t.price::float8 AS price, t.notes, t.status,
                o.name AS origin_name, d.name AS destination_name, c.currency_symbol
         FROM published_trips t
         JOIN areas o ON o.id = t.origin_area_id
         JOIN areas d ON d.id = t.destination_area_id
         JOIN countries c ON c.id = o.country_id
         WHERE t.driver_id = $1
         ORDER BY t.departure_time DESC LIMIT 100`,
        [req.user.id]);
      res.json(rows);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to load your trips.' });
    }
  });

  // Driver: record a finished trip and how many passengers it carried; this is what counts as income.
  router.post('/published-trips/:id/complete', requireAuth, requireRole('driver'), async (req, res) => {
    const passengers = Number(req.body.passengers);
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Invalid id.' });
    if (!Number.isInteger(passengers) || passengers < 0 || passengers > 500) return res.status(400).json({ error: 'passengers must be a whole number.' });
    const distance = req.body.distance_km === undefined || req.body.distance_km === '' ? null : Number(req.body.distance_km);
    if (distance !== null && !(distance >= 0 && distance <= 5000)) return res.status(400).json({ error: 'distance_km must be between 0 and 5000.' });
    try {
      const { rowCount } = await pool.query(
        `UPDATE published_trips SET status = 'completed', passengers = $3, distance_km = $4, completed_at = NOW()
         WHERE id = $1 AND driver_id = $2 AND status = 'scheduled' AND departure_time <= NOW()`,
        [req.params.id, req.user.id, passengers, distance]);
      rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Trip not found, not yet departed, or already closed.' });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to complete trip.' });
    }
  });

  // Driver: cancel own trip.
  router.delete('/published-trips/:id', requireAuth, requireRole('driver'), async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Invalid id.' });
    const { rowCount } = await pool.query(
      `UPDATE published_trips SET status = 'cancelled' WHERE id = $1 AND driver_id = $2 AND status = 'scheduled'`,
      [req.params.id, req.user.id]);
    rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Trip not found.' });
  });

  return router;
};
