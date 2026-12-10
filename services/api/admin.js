const express = require('express');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Back-office API. Every route requires the admin role.
module.exports = function createAdmin(pool, { requireAuth, requireRole }) {
  const router = express.Router();
  router.use(requireAuth, requireRole('admin'));

  const fail = (res, err, msg) => { console.error(err); res.status(500).json({ error: msg }); };

  router.get('/stats', async (req, res) => {
    try {
      const { rows } = await pool.query(`
        SELECT
          (SELECT count(*) FROM users)::int AS users,
          (SELECT count(*) FROM user_roles WHERE role = 'driver')::int AS drivers,
          (SELECT count(*) FROM subscriptions WHERE status = 'active' AND end_date >= CURRENT_DATE)::int AS active_subscriptions,
          (SELECT count(*) FROM subscriptions WHERE end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 7 AND status = 'active')::int AS expiring_soon,
          (SELECT count(*) FROM published_trips WHERE status = 'scheduled' AND departure_time >= NOW())::int AS upcoming_trips,
          (SELECT count(*) FROM published_trips)::int AS total_trips`);
      res.json(rows[0]);
    } catch (err) { fail(res, err, 'Failed to load stats.'); }
  });

  router.get('/users', async (req, res) => {
    const q = String(req.query.q || '').trim();
    try {
      const { rows } = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.phone_number, u.is_active, u.created_at, u.last_login_at,
                COALESCE(array_agg(r.role::text) FILTER (WHERE r.role IS NOT NULL), '{}') AS roles
         FROM users u LEFT JOIN user_roles r ON r.user_id = u.id
         WHERE ($1 = '' OR u.full_name ILIKE $2 OR u.email ILIKE $2 OR u.phone_number ILIKE $2)
         GROUP BY u.id ORDER BY u.created_at DESC LIMIT 200`,
        [q, `%${q.replace(/[%_\\]/g, '\\$&')}%`]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load users.'); }
  });

  router.patch('/users/:id', async (req, res) => {
    const { id } = req.params;
    if (!UUID.test(id)) return res.status(400).json({ error: 'Invalid id.' });
    if (typeof req.body.is_active !== 'boolean') return res.status(400).json({ error: 'is_active (boolean) required.' });
    if (id === req.user.id) return res.status(400).json({ error: 'You cannot disable your own account.' });
    try {
      const { rowCount } = await pool.query('UPDATE users SET is_active = $2 WHERE id = $1', [id, req.body.is_active]);
      if (!rowCount) return res.status(404).json({ error: 'User not found.' });
      if (!req.body.is_active) await pool.query('DELETE FROM refresh_tokens WHERE user_id = $1', [id]);
      res.json({ success: true });
    } catch (err) { fail(res, err, 'Failed to update user.'); }
  });

  router.get('/drivers', async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.phone_number, u.is_active,
                s.status AS sub_status, s.end_date, s.payment_interval,
                (s.status = 'active' AND s.end_date >= CURRENT_DATE) AS sub_active,
                v.make AS vehicle_make, v.license_plate,
                (SELECT count(*) FROM published_trips t WHERE t.driver_id = u.id)::int AS trips
         FROM users u
         JOIN user_roles r ON r.user_id = u.id AND r.role = 'driver'
         LEFT JOIN LATERAL (SELECT * FROM subscriptions WHERE driver_id = u.id ORDER BY end_date DESC LIMIT 1) s ON true
         LEFT JOIN LATERAL (SELECT make, license_plate FROM vehicles WHERE driver_id = u.id AND is_active ORDER BY id LIMIT 1) v ON true
         ORDER BY u.full_name LIMIT 300`);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load drivers.'); }
  });

  // Extend (adds days from today or from the current end date, whichever is later) or cancel a membership.
  router.post('/drivers/:id/subscription', async (req, res) => {
    const { id } = req.params;
    const { action } = req.body;
    if (!UUID.test(id)) return res.status(400).json({ error: 'Invalid id.' });
    if (!['extend', 'cancel'].includes(action)) return res.status(400).json({ error: 'action must be extend or cancel.' });
    const days = Math.min(Math.max(parseInt(req.body.days, 10) || 30, 1), 366);
    try {
      const sub = (await pool.query('SELECT id, end_date FROM subscriptions WHERE driver_id = $1 ORDER BY end_date DESC LIMIT 1', [id])).rows[0];
      if (action === 'cancel') {
        if (!sub) return res.status(404).json({ error: 'No subscription.' });
        await pool.query(`UPDATE subscriptions SET status = 'canceled', updated_at = NOW() WHERE id = $1`, [sub.id]);
      } else if (sub) {
        await pool.query(
          `UPDATE subscriptions SET status = 'active', end_date = GREATEST(end_date, CURRENT_DATE) + $2::int, updated_at = NOW() WHERE id = $1`,
          [sub.id, days]);
      } else {
        await pool.query(
          `INSERT INTO subscriptions (driver_id, start_date, end_date, status, payment_interval)
           VALUES ($1, CURRENT_DATE, CURRENT_DATE + $2::int, 'active', 'monthly')`, [id, days]);
      }
      res.json({ success: true });
    } catch (err) { fail(res, err, 'Failed to update subscription.'); }
  });

  router.get('/trips', async (req, res) => {
    const { status } = req.query;
    if (status && !['scheduled', 'cancelled', 'completed'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    try {
      const { rows } = await pool.query(
        `SELECT t.id, t.status, t.vehicle_type, t.departure_time, t.price::float8 AS price, t.seats_available,
                o.name AS origin_name, d.name AS destination_name, u.full_name AS driver_name, c.currency_symbol
         FROM published_trips t
         JOIN areas o ON o.id = t.origin_area_id JOIN areas d ON d.id = t.destination_area_id
         JOIN countries c ON c.id = o.country_id JOIN users u ON u.id = t.driver_id
         WHERE ($1::text IS NULL OR t.status = $1)
         ORDER BY t.departure_time DESC LIMIT 200`, [status || null]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load trips.'); }
  });

  router.post('/trips/:id/cancel', async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Invalid id.' });
    try {
      const { rowCount } = await pool.query(`UPDATE published_trips SET status = 'cancelled' WHERE id = $1 AND status = 'scheduled'`, [req.params.id]);
      rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Scheduled trip not found.' });
    } catch (err) { fail(res, err, 'Failed to cancel trip.'); }
  });

  return router;
};
