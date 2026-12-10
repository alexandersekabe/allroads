const express = require('express');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VEHICLE_TYPES = ['taxi', 'maxi_taxi', 'bus', 'bakkie', 'other'];
const CATEGORIES = ['fuel', 'maintenance', 'tyres', 'insurance', 'licensing', 'tracking', 'tolls', 'finance', 'wages', 'parking', 'admin', 'other'];
// Categories a typical operator incurs; used to flag costs that may not have been captured yet.
const EXPECTED = ['fuel', 'maintenance', 'tyres', 'insurance', 'licensing', 'tracking', 'tolls', 'finance', 'wages'];
const TZ = 'Africa/Johannesburg';

// Tax year runs 1 March to end February (South African individual/provisional taxpayers). `year` is the starting year.
function taxYear(raw) {
  const now = new Date();
  const fallback = now.getUTCMonth() >= 2 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const year = Number.isInteger(Number(raw)) && Number(raw) > 2000 && Number(raw) < 2100 ? Number(raw) : fallback;
  return { year, from: `${year}-03-01`, to: `${year + 1}-03-01` };
}

const num = (v) => Number(v) || 0;
const round = (v) => Math.round(v * 100) / 100;
const DAY = 86400000;

// Straight-line wear-and-tear for the tax year, pro-rated from the purchase date and never more than the cost still unclaimed.
// Default life is 5 years (20% a year); an estimate for record keeping, the accountant confirms the allowance.
function wearAndTear(v, from, to) {
  if (!v.purchase_price || !v.purchase_date) return 0;
  const bought = Date.parse(v.purchase_date);
  const start = Math.max(bought, Date.parse(from));
  const end = Date.parse(to);
  if (end <= start) return 0;
  const yearly = v.purchase_price / v.wear_tear_years;
  const claimedBefore = Math.min(v.purchase_price, (yearly * Math.max(0, Date.parse(from) - bought)) / (365 * DAY));
  return round(Math.min(v.purchase_price - claimedBefore, (yearly * (end - start)) / (365 * DAY)));
}

// Fleet owner back-office: vehicles, expenses and a tax-year profit summary. Income comes only from completed AllRoads trips.
module.exports = function createOwner(pool, { requireAuth, requireRole }) {
  const router = express.Router();
  const fail = (res, err, msg) => { console.error(err); res.status(500).json({ error: msg }); };

  // Becoming an owner needs a first vehicle and the registration payment (R0.00), done in one transaction.
  router.post('/enroll', requireAuth, async (req, res) => {
    const { vehicle_type, make, license_plate, capacity, payment_accepted } = req.body;
    if (!VEHICLE_TYPES.includes(vehicle_type) || !String(license_plate || '').trim()) {
      return res.status(400).json({ error: 'Register your first vehicle (type and licence plate) to become an owner.' });
    }
    if (payment_accepted !== true) return res.status(402).json({ error: 'Please complete the registration payment.' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'owner') ON CONFLICT DO NOTHING`, [req.user.id]);
      await client.query(`INSERT INTO vehicles (driver_id, owner_id, type, make, license_plate, capacity, is_active) VALUES ($1, $1, $2, $3, $4, $5, true)`,
        [req.user.id, vehicle_type, String(make || '').slice(0, 120) || null, String(license_plate).trim().toUpperCase(), parseInt(capacity, 10) || 4]);
      await client.query(`INSERT INTO registration_payments (user_id, kind, amount, currency, reference) VALUES ($1, 'owner', 0, 'ZAR', $2)`, [req.user.id, `MR-O-${Date.now()}`]);
      await client.query('COMMIT');
      res.status(201).json({ success: true });
    } catch (err) {
      await client.query('ROLLBACK');
      if (err.code === '23505') return res.status(409).json({ error: 'License plate already registered.' });
      fail(res, err, 'Failed to enrol as owner.');
    } finally { client.release(); }
  });

  router.use(requireAuth, requireRole('owner'));

  router.get('/vehicles', async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT v.id, v.type, v.make, v.license_plate, v.capacity, v.is_active, v.driver_id, u.full_name AS driver_name,
                v.purchase_price::float8 AS purchase_price, v.purchase_date::text AS purchase_date, v.wear_tear_years
         FROM vehicles v LEFT JOIN users u ON u.id = v.driver_id
         WHERE v.owner_id = $1 ORDER BY v.license_plate`, [req.user.id]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load vehicles.'); }
  });

  // Add a vehicle to the fleet. With driver_email it is assigned to that driver, otherwise the owner drives it.
  router.post('/vehicles', async (req, res) => {
    const { vehicle_type, make, license_plate, capacity, driver_email, purchase_date, odometer_km } = req.body;
    const price = req.body.purchase_price === undefined || req.body.purchase_price === '' ? null : Number(req.body.purchase_price);
    const years = parseInt(req.body.wear_tear_years, 10) || 5;
    const odo = odometer_km === undefined || odometer_km === '' ? null : Number(odometer_km);
    if (!VEHICLE_TYPES.includes(vehicle_type) || !String(license_plate || '').trim()) {
      return res.status(400).json({ error: 'vehicle_type and license_plate required.' });
    }
    if ((price !== null && !(price >= 0)) || years < 1 || years > 20 || (odo !== null && !(Number.isInteger(odo) && odo >= 0))
      || (purchase_date && !/^\d{4}-\d{2}-\d{2}$/.test(purchase_date))) {
      return res.status(400).json({ error: 'Check purchase price, purchase date, wear-and-tear years and odometer.' });
    }
    try {
      let driverId = req.user.id;
      if (driver_email) {
        const d = (await pool.query(
          `SELECT u.id FROM users u JOIN user_roles r ON r.user_id = u.id AND r.role = 'driver' WHERE u.email = LOWER($1)`,
          [String(driver_email).trim()])).rows[0];
        if (!d) return res.status(404).json({ error: 'No driver found with that email. They must register as a driver first.' });
        driverId = d.id;
      }
      const { rows } = await pool.query(
        `INSERT INTO vehicles (driver_id, owner_id, type, make, license_plate, capacity, is_active, purchase_price, purchase_date, wear_tear_years)
         VALUES ($1, $2, $3, $4, $5, $6, true, $7, $8, $9) RETURNING id`,
        [driverId, req.user.id, vehicle_type, String(make || '').slice(0, 120) || null, String(license_plate).trim().toUpperCase(),
          parseInt(capacity, 10) || 4, price, purchase_date || null, years]);
      if (odo !== null) {
        await pool.query('INSERT INTO odometer_readings (vehicle_id, reading_km, read_on) VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE))',
          [rows[0].id, odo, purchase_date || null]);
      }
      res.status(201).json(rows[0]);
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'License plate already registered.' });
      if (err.code === '22007' || err.code === '22008') return res.status(400).json({ error: 'Invalid date.' });
      fail(res, err, 'Failed to add vehicle.');
    }
  });

  router.post('/vehicles/:id/odometer', async (req, res) => {
    const km = Number(req.body.reading_km);
    const readOn = req.body.read_on || null;
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Invalid vehicle.' });
    if (!Number.isInteger(km) || km < 0 || (readOn && !/^\d{4}-\d{2}-\d{2}$/.test(readOn))) {
      return res.status(400).json({ error: 'reading_km (whole number) and optional read_on (YYYY-MM-DD) required.' });
    }
    try {
      const own = await pool.query('SELECT 1 FROM vehicles WHERE id = $1 AND owner_id = $2', [req.params.id, req.user.id]);
      if (!own.rowCount) return res.status(404).json({ error: 'Vehicle not found.' });
      await pool.query('INSERT INTO odometer_readings (vehicle_id, reading_km, read_on) VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE))',
        [req.params.id, km, readOn]);
      res.status(201).json({ success: true });
    } catch (err) {
      if (err.code === '22007' || err.code === '22008') return res.status(400).json({ error: 'Invalid date.' });
      fail(res, err, 'Failed to save odometer reading.');
    }
  });

  router.get('/expenses', async (req, res) => {
    const { from, to } = taxYear(req.query.year);
    try {
      const { rows } = await pool.query(
        `SELECT e.id, e.category, e.amount::float8 AS amount, e.incurred_on::text AS incurred_on, e.description, e.tax_deductible,
                e.vehicle_id, v.license_plate
         FROM expenses e LEFT JOIN vehicles v ON v.id = e.vehicle_id
         WHERE e.owner_id = $1 AND e.incurred_on >= $2::date AND e.incurred_on < $3::date
         ORDER BY e.incurred_on DESC, e.created_at DESC LIMIT 500`, [req.user.id, from, to]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load expenses.'); }
  });

  router.post('/expenses', async (req, res) => {
    const { vehicle_id, category, amount, incurred_on, description, tax_deductible } = req.body;
    if (!CATEGORIES.includes(category) || !(Number(amount) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(incurred_on || '')) {
      return res.status(400).json({ error: 'category, positive amount and incurred_on (YYYY-MM-DD) required.' });
    }
    if (vehicle_id && !UUID.test(vehicle_id)) return res.status(400).json({ error: 'Invalid vehicle.' });
    try {
      if (vehicle_id) {
        const own = await pool.query('SELECT 1 FROM vehicles WHERE id = $1 AND owner_id = $2', [vehicle_id, req.user.id]);
        if (!own.rowCount) return res.status(404).json({ error: 'Vehicle not found.' });
      }
      const { rows } = await pool.query(
        `INSERT INTO expenses (owner_id, vehicle_id, category, amount, incurred_on, description, tax_deductible)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [req.user.id, vehicle_id || null, category, amount, incurred_on, String(description || '').slice(0, 200) || null,
          tax_deductible !== false]);
      res.status(201).json(rows[0]);
    } catch (err) {
      if (err.code === '22007' || err.code === '22008') return res.status(400).json({ error: 'Invalid date.' });
      fail(res, err, 'Failed to save expense.');
    }
  });

  router.delete('/expenses/:id', async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Invalid id.' });
    const { rowCount } = await pool.query('DELETE FROM expenses WHERE id = $1 AND owner_id = $2', [req.params.id, req.user.id]);
    rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Expense not found.' });
  });

  async function summarise(ownerId, rawYear) {
    const ty = taxYear(rawYear);
    const vehicles = (await pool.query(
      `SELECT v.id, v.type, v.make, v.license_plate, u.full_name AS driver_name,
              v.purchase_price::float8 AS purchase_price, v.purchase_date::text AS purchase_date, v.wear_tear_years
       FROM vehicles v LEFT JOIN users u ON u.id = v.driver_id WHERE v.owner_id = $1 ORDER BY v.license_plate`, [ownerId])).rows;
    const income = (await pool.query(
      `SELECT t.vehicle_id, count(*)::int AS trips, COALESCE(sum(t.passengers), 0)::int AS passengers,
              COALESCE(sum(t.price * COALESCE(t.passengers, 0)), 0)::float8 AS income,
              COALESCE(sum(t.distance_km), 0)::float8 AS trip_km
       FROM published_trips t JOIN vehicles v ON v.id = t.vehicle_id
       WHERE v.owner_id = $1 AND t.status = 'completed'
         AND (t.departure_time AT TIME ZONE '${TZ}')::date >= $2::date AND (t.departure_time AT TIME ZONE '${TZ}')::date < $3::date
       GROUP BY t.vehicle_id`, [ownerId, ty.from, ty.to])).rows;
    const readings = (await pool.query(
      `SELECT o.vehicle_id, o.reading_km, o.read_on::text AS read_on FROM odometer_readings o
       JOIN vehicles v ON v.id = o.vehicle_id WHERE v.owner_id = $1 AND o.read_on < $2::date ORDER BY o.read_on, o.reading_km`,
      [ownerId, ty.to])).rows;
    const expenses = (await pool.query(
      `SELECT vehicle_id, category, tax_deductible, sum(amount)::float8 AS total
       FROM expenses WHERE owner_id = $1 AND incurred_on >= $2::date AND incurred_on < $3::date
       GROUP BY vehicle_id, category, tax_deductible`, [ownerId, ty.from, ty.to])).rows;

    const byVehicle = new Map(vehicles.map((v) => [v.id, { ...v, trips: 0, passengers: 0, income: 0, trip_km: 0, expenses: 0, deductible: 0 }]));
    const unallocated = { expenses: 0, deductible: 0 };
    const cats = new Map();
    for (const i of income) Object.assign(byVehicle.get(i.vehicle_id) || {}, { trips: i.trips, passengers: i.passengers, income: i.income, trip_km: round(i.trip_km) });
    // Odometer km for the year: last reading before the year (or the first one in it) up to the latest reading.
    const odo = new Map();
    for (const r of readings) {
      const o = odo.get(r.vehicle_id) || { base: null, first: null, last: null };
      if (r.read_on < ty.from) o.base = r.reading_km;
      else { o.first ??= r.reading_km; }
      o.last = r.reading_km;
      odo.set(r.vehicle_id, o);
    }
    for (const e of expenses) {
      const target = byVehicle.get(e.vehicle_id) || unallocated;
      target.expenses += e.total;
      if (e.tax_deductible) target.deductible += e.total;
      const c = cats.get(e.category) || { category: e.category, total: 0, deductible: 0 };
      c.total += e.total;
      if (e.tax_deductible) c.deductible += e.total;
      cats.set(e.category, c);
    }

    const rows = [...byVehicle.values()].map((v) => {
      const o = odo.get(v.id);
      const odometer_km = o && o.last !== null ? Math.max(0, o.last - (o.base ?? o.first)) : null;
      const km = odometer_km || v.trip_km;
      const wear = wearAndTear(v, ty.from, ty.to);
      return {
        ...v, odometer_km, km, wear_and_tear: wear,
        profit: round(v.income - v.expenses), expenses: round(v.expenses), deductible: round(v.deductible),
        cost_per_km: km > 0 ? round((v.expenses + wear) / km) : null,
      };
    });
    const totalIncome = round(rows.reduce((s, v) => s + v.income, 0));
    const totalExpenses = round(rows.reduce((s, v) => s + v.expenses, 0) + unallocated.expenses);
    const totalDeductible = round(rows.reduce((s, v) => s + v.deductible, 0) + unallocated.deductible);
    const totalWear = round(rows.reduce((s, v) => s + v.wear_and_tear, 0));
    return {
      year: ty.year, from: ty.from, to: ty.to,
      totals: {
        income: totalIncome, expenses: totalExpenses, deductible: totalDeductible, wear_and_tear: totalWear,
        trips: rows.reduce((s, v) => s + v.trips, 0), passengers: rows.reduce((s, v) => s + v.passengers, 0),
        km: round(rows.reduce((s, v) => s + v.km, 0)),
        profit: round(totalIncome - totalExpenses), taxable_profit: round(totalIncome - totalDeductible - totalWear),
      },
      vehicles: rows,
      unallocated: { expenses: round(unallocated.expenses), deductible: round(unallocated.deductible) },
      by_category: [...cats.values()].map((c) => ({ ...c, total: round(c.total), deductible: round(c.deductible) })).sort((a, b) => b.total - a.total),
      missing_categories: EXPECTED.filter((c) => !cats.has(c)),
    };
  }

  router.get('/summary', async (req, res) => {
    try { res.json(await summarise(req.user.id, req.query.year)); } catch (err) { fail(res, err, 'Failed to build summary.'); }
  });

  // Accountant-ready CSV: income per completed trip, then expenses, for the tax year.
  router.get('/export.csv', async (req, res) => {
    const ty = taxYear(req.query.year);
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    try {
      const trips = (await pool.query(
        `SELECT (t.departure_time AT TIME ZONE '${TZ}')::date::text AS d, v.license_plate, o.name AS o, de.name AS dest,
                t.price::float8 AS price, COALESCE(t.passengers, 0) AS pax
         FROM published_trips t JOIN vehicles v ON v.id = t.vehicle_id
         JOIN areas o ON o.id = t.origin_area_id JOIN areas de ON de.id = t.destination_area_id
         WHERE v.owner_id = $1 AND t.status = 'completed'
           AND (t.departure_time AT TIME ZONE '${TZ}')::date >= $2::date AND (t.departure_time AT TIME ZONE '${TZ}')::date < $3::date
         ORDER BY t.departure_time`, [req.user.id, ty.from, ty.to])).rows;
      const exps = (await pool.query(
        `SELECT e.incurred_on::text AS d, v.license_plate, e.category, e.description, e.amount::float8 AS amount, e.tax_deductible
         FROM expenses e LEFT JOIN vehicles v ON v.id = e.vehicle_id
         WHERE e.owner_id = $1 AND e.incurred_on >= $2::date AND e.incurred_on < $3::date ORDER BY e.incurred_on`,
        [req.user.id, ty.from, ty.to])).rows;
      const lines = [['Type', 'Date', 'Vehicle', 'Category/Route', 'Description', 'Amount', 'Deductible'].map(cell).join(',')];
      for (const t of trips) lines.push(['Income', t.d, t.license_plate, `${t.o} - ${t.dest}`, `${t.pax} passengers x ${t.price}`, round(t.price * t.pax), ''].map(cell).join(','));
      for (const e of exps) lines.push(['Expense', e.d, e.license_plate || 'General', e.category, e.description, e.amount, e.tax_deductible ? 'yes' : 'no'].map(cell).join(','));
      res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="myroad-${ty.year}-${ty.year + 1}.csv"` });
      res.send(lines.join('\n'));
    } catch (err) { fail(res, err, 'Failed to export.'); }
  });

  return router;
};
