const express = require('express');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = function createCourier(pool, { requireAuth, requireRole }) {
  const router = express.Router();
  const fail = (res, err, message) => { console.error(err); res.status(500).json({ error: message }); };

  router.use(requireAuth);

  router.get('/application', async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT a.id, a.vehicle_plate, a.vehicle_details, a.owner_name, a.status, a.created_at, a.reviewed_at,
                COALESCE((SELECT json_agg(json_build_object('origin', r.origin, 'destination', r.destination)
                         ORDER BY r.origin, r.destination)
                          FROM courier_driver_routes r WHERE r.application_id = a.id), '[]'::json) AS routes
         FROM courier_driver_applications a WHERE a.user_id = $1`, [req.user.id]);
      res.json(rows[0] || null);
    } catch (err) { fail(res, err, 'Failed to load courier application.'); }
  });

  router.post('/application', async (req, res) => {
    const { vehicle_plate, vehicle_details, owner_name, routes, opt_in } = req.body || {};
    const plate = typeof vehicle_plate === 'string' ? vehicle_plate.trim().toUpperCase() : '';
    const details = typeof vehicle_details === 'string' ? vehicle_details.trim() : '';
    const owner = typeof owner_name === 'string' ? owner_name.trim() : '';
    if (!plate || plate.length > 32 || !details || details.length > 120 || !owner || owner.length > 120 || opt_in !== true) {
      return res.status(400).json({ error: 'Vehicle plate, vehicle details, owner name and driver opt-in are required.' });
    }
    if (!Array.isArray(routes) || routes.length < 1 || routes.length > 20) {
      return res.status(400).json({ error: 'Provide between 1 and 20 courier routes.' });
    }
    const clean = [];
    const seen = new Set();
    for (const route of routes) {
      const origin = typeof route?.origin === 'string' ? route.origin.trim() : '';
      const destination = typeof route?.destination === 'string' ? route.destination.trim() : '';
      const key = `${origin.toLowerCase()}\u0000${destination.toLowerCase()}`;
      if (!origin || !destination || origin.length > 120 || destination.length > 120 ||
          origin.toLowerCase() === destination.toLowerCase() || seen.has(key)) {
        return res.status(400).json({ error: 'Routes need different origin and destination names and cannot be duplicated.' });
      }
      seen.add(key);
      clean.push({ origin, destination });
    }

    let client;
    try {
      client = await pool.connect();
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO courier_driver_applications (user_id, vehicle_plate, vehicle_details, owner_name)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id) DO UPDATE SET vehicle_plate = EXCLUDED.vehicle_plate,
           vehicle_details = EXCLUDED.vehicle_details, owner_name = EXCLUDED.owner_name, opted_in_at = NOW(),
           status = 'pending', vehicle_id = NULL, owner_consent_verified_at = NULL, reviewed_by = NULL, reviewed_at = NULL, created_at = NOW()
         WHERE courier_driver_applications.status = 'rejected'
         RETURNING id`, [req.user.id, plate, details, owner]);
      if (!rows.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'You already have a pending or approved courier application.' });
      }
      await client.query('DELETE FROM courier_driver_routes WHERE application_id = $1', [rows[0].id]);
      for (const route of clean) {
        await client.query('INSERT INTO courier_driver_routes (application_id, origin, destination) VALUES ($1, $2, $3)',
          [rows[0].id, route.origin, route.destination]);
      }
      await client.query('COMMIT');
      res.status(201).json({ id: rows[0].id, status: 'pending' });
    } catch (err) {
      if (client) {
        try { await client.query('ROLLBACK'); } catch (rollbackError) { console.error(rollbackError); }
      }
      fail(res, err, 'Failed to submit courier application.');
    } finally { if (client) client.release(); }
  });

  router.get('/admin/applications', requireRole('admin'), async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT a.id, a.vehicle_plate, a.vehicle_details, a.owner_name, a.status, a.created_at, a.reviewed_at,
                a.owner_consent_verified_at, u.full_name, u.email, u.phone_number,
                v.id AS registered_vehicle_id, v.license_plate AS registered_plate, v.is_active AS registered_vehicle_active,
                owner.full_name AS registered_owner, driver.full_name AS registered_driver,
                COALESCE((SELECT json_agg(json_build_object('origin', r.origin, 'destination', r.destination)
                         ORDER BY r.origin, r.destination)
                          FROM courier_driver_routes r WHERE r.application_id = a.id), '[]'::json) AS routes
         FROM courier_driver_applications a JOIN users u ON u.id = a.user_id
         LEFT JOIN LATERAL (SELECT id, license_plate, owner_id, driver_id, is_active FROM vehicles
                            WHERE UPPER(license_plate) = a.vehicle_plate LIMIT 1) v ON true
         LEFT JOIN users owner ON owner.id = v.owner_id
         LEFT JOIN users driver ON driver.id = v.driver_id
         ORDER BY (a.status = 'pending') DESC, a.created_at DESC LIMIT 300`);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load courier applications.'); }
  });

  router.post('/admin/applications/:id/review', requireRole('admin'), async (req, res) => {
    const { action, owner_consent_verified } = req.body || {};
    if (!UUID.test(req.params.id) || !['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Valid application and review action required.' });
    }
    if (action === 'approve' && owner_consent_verified !== true) {
      return res.status(400).json({ error: 'Verify vehicle-owner consent before approving.' });
    }
    try {
      const { rowCount } = await pool.query(
        `UPDATE courier_driver_applications
         SET status = $2, reviewed_by = $3, reviewed_at = NOW(),
             owner_consent_verified_at = CASE WHEN $2 = 'approved' THEN NOW() ELSE NULL END,
             vehicle_id = CASE WHEN $2 = 'approved' THEN
               (SELECT v.id FROM vehicles v WHERE UPPER(v.license_plate) = courier_driver_applications.vehicle_plate AND v.is_active LIMIT 1)
               ELSE NULL END
         WHERE id = $1 AND status = 'pending'
           AND ($2 <> 'approved' OR EXISTS (
             SELECT 1 FROM vehicles v WHERE UPPER(v.license_plate) = courier_driver_applications.vehicle_plate AND v.is_active
           ))`,
        [req.params.id, action === 'approve' ? 'approved' : 'rejected', req.user.id]);
      if (!rowCount) return res.status(409).json({ error: 'Application is not pending, or an active registered vehicle was not found.' });
      res.json({ success: true });
    } catch (err) { fail(res, err, 'Failed to review courier application.'); }
  });

  return router;
};
