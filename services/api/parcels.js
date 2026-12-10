const express = require('express');
const crypto = require('crypto');

const TOWNS = ['Mahikeng', 'Zeerust', 'Lichtenburg'];
// Approximate road distances in km between launch towns; used only to estimate prices.
const KM = { 'Mahikeng-Zeerust': 70, 'Mahikeng-Lichtenburg': 95, 'Zeerust-Lichtenburg': 75 };
const SERVICES = {
  same_day: { label: 'Same Day', base: 110, perKm: 1.4, perKg: 6, eta: 'Delivered today' },
  next_day: { label: 'Next Day', base: 70, perKm: 0.9, perKg: 4, eta: 'Delivered the next working day' },
  economy: { label: 'Economy Road', base: 45, perKm: 0.5, perKg: 3, eta: 'Delivered within 2-3 working days' },
};
const STATUSES = ['booked', 'collected', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled'];
const STATUS_LABEL = {
  booked: 'Booked', collected: 'Collected', in_transit: 'In transit',
  out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
};
const PHONE = /^\+?[0-9 ()-]{9,20}$/;

const distance = (a, b) => (a === b ? 10 : KM[[a, b].sort().join('-')]);

function quote({ from, to, service, weight }) {
  const s = SERVICES[service];
  const km = distance(from, to);
  const kg = Number(weight);
  if (!s || !TOWNS.includes(from) || !TOWNS.includes(to) || !km || !(kg > 0 && kg <= 70)) return null;
  const price = Math.round(s.base + km * s.perKm + Math.max(0, kg - 2) * s.perKg);
  return { service, service_label: s.label, eta: s.eta, km, weight_kg: kg, price, currency: 'ZAR', symbol: 'R' };
}

const newWaybill = () => `BK${crypto.randomInt(0, 1000000).toString().padStart(6, '0')}`;
const clean = (v, max) => String(v ?? '').trim().slice(0, max);

// Bakie Courier: quotes, bookings, public tracking by waybill, and admin status updates.
module.exports = function createParcels(pool, { requireAuth, requireRole }) {
  const router = express.Router();
  const fail = (res, err, msg) => { console.error(err); res.status(500).json({ error: msg }); };
  const optionalAuth = (req, res, next) => (req.headers.authorization ? requireAuth(req, { status: () => ({ json: () => next() }) }, next) : next());

  router.get('/options', (req, res) => {
    res.json({
      towns: TOWNS,
      statuses: STATUSES.map((s) => ({ status: s, label: STATUS_LABEL[s] })),
      services: Object.entries(SERVICES).map(([id, s]) => ({ id, label: s.label, eta: s.eta })),
    });
  });

  // Public list of registered drivers and their active vehicles. No contact details or full plates.
  router.get('/drivers', async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT v.id, v.type, v.make, v.model, v.capacity, v.license_plate,
                u.full_name,
                COALESCE((SELECT json_agg(DISTINCT a.name) FROM driver_areas da
                          JOIN areas a ON a.id = da.area_id WHERE da.driver_id = u.id), '[]'::json) AS areas,
                COALESCE((SELECT json_agg(json_build_object('origin', r.origin, 'destination', r.destination))
                          FROM courier_driver_applications ca
                          JOIN courier_driver_routes r ON r.application_id = ca.id
                          WHERE ca.user_id = u.id AND ca.status = 'approved'), '[]'::json) AS routes,
                EXISTS (SELECT 1 FROM courier_driver_applications ca
                        WHERE ca.user_id = u.id AND ca.status = 'approved') AS courier_approved
         FROM vehicles v
         JOIN users u ON u.id = v.driver_id
         WHERE v.is_active = TRUE AND u.is_active = TRUE
         ORDER BY u.full_name, v.license_plate`);
      res.json(rows.map((r) => {
        const parts = String(r.full_name || '').trim().split(/\s+/);
        const plate = String(r.license_plate || '');
        return {
          id: r.id,
          driver: parts[0] ? `${parts[0]}${parts[1] ? ' ' + parts[1][0] + '.' : ''}` : 'Driver',
          type: r.type,
          vehicle: [r.make, r.model].filter(Boolean).join(' ') || r.type,
          capacity: r.capacity,
          plate: plate.length > 3 ? `${plate.slice(0, 3)}…${plate.slice(-1)}` : plate,
          areas: r.areas,
          routes: r.routes,
          courier_approved: r.courier_approved,
        };
      }));
    } catch (err) { console.error(err); res.status(500).json({ error: 'Failed to load drivers.' }); }
  });

  router.get('/quote', (req, res) => {
    const q = quote({ from: req.query.from, to: req.query.to, service: req.query.service, weight: req.query.weight });
    if (!q) return res.status(400).json({ error: 'Choose a launch town to collect from and deliver to, a service, and a weight up to 70 kg.' });
    res.json(q);
  });

  router.post('/parcels', optionalAuth, async (req, res) => {
    const b = req.body || {};
    const q = quote({ from: b.origin_town, to: b.destination_town, service: b.service, weight: b.weight_kg });
    const f = {
      sender_name: clean(b.sender_name, 120), sender_phone: clean(b.sender_phone, 32),
      recipient_name: clean(b.recipient_name, 120), recipient_phone: clean(b.recipient_phone, 32),
      pickup_address: clean(b.pickup_address, 200), delivery_address: clean(b.delivery_address, 200),
    };
    if (!q) return res.status(400).json({ error: 'Choose valid towns, a service and a weight up to 70 kg.' });
    if (Object.values(f).some((v) => !v)) return res.status(400).json({ error: 'Sender, recipient and both addresses are required.' });
    if (!PHONE.test(f.sender_phone) || !PHONE.test(f.recipient_phone)) return res.status(400).json({ error: 'Enter valid phone numbers.' });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      let parcel;
      for (let i = 0; i < 5 && !parcel; i++) {
        parcel = (await client.query(
          `INSERT INTO parcels (waybill, sender_id, sender_name, sender_phone, recipient_name, recipient_phone, origin_town, destination_town,
                                pickup_address, delivery_address, description, weight_kg, service, price)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (waybill) DO NOTHING
           RETURNING id, waybill, status, price::float8 AS price`,
          [newWaybill(), req.user?.id || null, f.sender_name, f.sender_phone, f.recipient_name, f.recipient_phone, b.origin_town, b.destination_town,
            f.pickup_address, f.delivery_address, clean(b.description, 200) || null, q.weight_kg, q.service, q.price])).rows[0];
      }
      if (!parcel) throw new Error('Could not allocate a waybill.');
      await client.query(`INSERT INTO parcel_events (parcel_id, status, note) VALUES ($1, 'booked', 'Parcel booked')`, [parcel.id]);
      await client.query('COMMIT');
      res.status(201).json({ ...parcel, ...q });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      fail(res, err, 'Failed to book the parcel.');
    } finally { client.release(); }
  });

  // Public tracking: no contact details or addresses, only route, service, status and history.
  router.get('/track/:waybill', async (req, res) => {
    const waybill = String(req.params.waybill || '').trim().toUpperCase();
    if (!/^BK\d{6}$/.test(waybill)) return res.status(404).json({ error: 'We could not find that waybill.' });
    try {
      const p = (await pool.query(
        `SELECT id, waybill, status, service, origin_town, destination_town, created_at FROM parcels WHERE waybill = $1`, [waybill])).rows[0];
      if (!p) return res.status(404).json({ error: 'We could not find that waybill.' });
      const events = (await pool.query(
        'SELECT status, note, created_at FROM parcel_events WHERE parcel_id = $1 ORDER BY created_at, id', [p.id])).rows;
      res.json({ ...p, id: undefined, status_label: STATUS_LABEL[p.status], service_label: SERVICES[p.service].label,
        events: events.map((e) => ({ ...e, label: STATUS_LABEL[e.status] })) });
    } catch (err) { fail(res, err, 'Failed to load tracking.'); }
  });

  router.get('/my/parcels', requireAuth, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT waybill, status, service, origin_town, destination_town, recipient_name, price::float8 AS price, created_at
         FROM parcels WHERE sender_id = $1 ORDER BY created_at DESC LIMIT 100`, [req.user.id]);
      res.json(rows.map((r) => ({ ...r, status_label: STATUS_LABEL[r.status], service_label: SERVICES[r.service].label })));
    } catch (err) { fail(res, err, 'Failed to load your parcels.'); }
  });

  router.get('/admin/parcels', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT p.id, p.waybill, p.status, p.service, p.origin_town, p.destination_town, p.sender_name, p.sender_phone,
                p.recipient_name, p.recipient_phone, p.pickup_address, p.delivery_address, p.description, p.weight_kg::float8 AS weight_kg,
                p.price::float8 AS price, p.created_at, d.full_name AS driver_name
         FROM parcels p LEFT JOIN users d ON d.id = p.driver_id
         WHERE ($1::text IS NULL OR p.status = $1) ORDER BY p.created_at DESC LIMIT 200`, [STATUSES.includes(req.query.status) ? req.query.status : null]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load parcels.'); }
  });

  // Staff move a parcel along and can assign an approved courier driver by email.
  router.post('/admin/parcels/:id/status', requireAuth, requireRole('admin'), async (req, res) => {
    const status = req.body?.status;
    const note = clean(req.body?.note, 200) || null;
    const driverEmail = clean(req.body?.driver_email, 200).toLowerCase();
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    try {
      let driverId = null;
      if (driverEmail) {
        driverId = (await pool.query(
          `SELECT u.id FROM users u JOIN courier_driver_applications a ON a.user_id = u.id AND a.status = 'approved'
           WHERE u.email = $1`, [driverEmail])).rows[0]?.id;
        if (!driverId) return res.status(404).json({ error: 'No approved courier driver with that email.' });
      }
      const upd = await pool.query(
        `UPDATE parcels SET status = $2, driver_id = COALESCE($3, driver_id), updated_at = NOW() WHERE id = $1 RETURNING id`,
        [req.params.id, status, driverId]);
      if (!upd.rowCount) return res.status(404).json({ error: 'Parcel not found.' });
      await pool.query('INSERT INTO parcel_events (parcel_id, status, note) VALUES ($1, $2, $3)', [req.params.id, status, note || STATUS_LABEL[status]]);
      res.json({ success: true });
    } catch (err) {
      if (err.code === '22P02') return res.status(404).json({ error: 'Parcel not found.' });
      fail(res, err, 'Failed to update the parcel.');
    }
  });

  return router;
};
