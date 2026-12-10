const express = require('express');

const AREA_TYPES = ['province', 'city', 'suburb', 'township', 'village'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugify = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

const COUNTRY_COLS = `iso2, iso3, name, flag_emoji, dial_code, currency_code, currency_symbol, currency_name,
  center_lat::float8 AS center_lat, center_lng::float8 AS center_lng, min_lat::float8 AS min_lat, min_lng::float8 AS min_lng,
  max_lat::float8 AS max_lat, max_lng::float8 AS max_lng, default_zoom`;
const AREA_COLS = `a.id, a.country_id, a.parent_id, a.type, a.name, a.slug, a.lat::float8 AS lat, a.lng::float8 AS lng,
  a.min_lat::float8 AS min_lat, a.min_lng::float8 AS min_lng, a.max_lat::float8 AS max_lat, a.max_lng::float8 AS max_lng,
  a.default_zoom`;

// Great-circle distance in km between (a.lat, a.lng) and ($1, $2).
const HAVERSINE = `(2 * 6371 * asin(sqrt(
  power(sin(radians((a.lat::float8 - $1) / 2)), 2) +
  cos(radians($1)) * cos(radians(a.lat::float8)) * power(sin(radians((a.lng::float8 - $2) / 2)), 2))))`;

module.exports = function createAreas(pool, { requireAuth, requireRole }) {
  const router = express.Router();
  const fail = (res, err, msg) => { console.error(err); res.status(500).json({ error: msg }); };

  router.get('/countries', async (req, res) => {
    try {
      res.json((await pool.query(`SELECT ${COUNTRY_COLS} FROM countries WHERE is_active ORDER BY name`)).rows);
    } catch (err) { fail(res, err, 'Failed to load countries.'); }
  });

  router.get('/countries/:iso2', async (req, res) => {
    try {
      const { rows } = await pool.query(`SELECT ${COUNTRY_COLS} FROM countries WHERE iso2 = UPPER($1) AND is_active`, [req.params.iso2]);
      rows[0] ? res.json(rows[0]) : res.status(404).json({ error: 'Country not found.' });
    } catch (err) { fail(res, err, 'Failed to load country.'); }
  });

  // Children of an area, or provinces (top level) when parent_id is omitted.
  router.get('/countries/:iso2/areas', async (req, res) => {
    const { parent_id, type } = req.query;
    if (parent_id && !UUID.test(parent_id)) return res.status(400).json({ error: 'Invalid parent_id.' });
    if (type && !AREA_TYPES.includes(type)) return res.status(400).json({ error: 'Invalid type.' });
    try {
      const { rows } = await pool.query(
        `SELECT ${AREA_COLS} FROM areas a JOIN countries c ON c.id = a.country_id
         WHERE c.iso2 = UPPER($1) AND a.is_active
           AND ($2::uuid IS NULL AND a.parent_id IS NULL OR a.parent_id = $2::uuid)
           AND ($3::area_type IS NULL OR a.type = $3::area_type)
         ORDER BY a.name`,
        [req.params.iso2, parent_id || null, type || null]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Failed to load areas.'); }
  });

  router.get('/areas/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    const { type, country } = req.query;
    // An empty q is allowed when filtering by type, so pickers can list all towns.
    if (q.length < 2 && !(q === '' && type)) return res.status(400).json({ error: 'q must be at least 2 characters.' });
    const limit = Math.min(Number(req.query.limit) || 20, 50);
    if (type && !AREA_TYPES.includes(type)) return res.status(400).json({ error: 'Invalid type.' });
    try {
      const { rows } = await pool.query(
        `SELECT ${AREA_COLS}, c.iso2 AS country_iso2, p.name AS parent_name
         FROM areas a JOIN countries c ON c.id = a.country_id LEFT JOIN areas p ON p.id = a.parent_id
         WHERE a.is_active AND a.name ILIKE $1
           AND ($2::text IS NULL OR c.iso2 = UPPER($2))
           AND ($3::area_type IS NULL OR a.type = $3::area_type)
         ORDER BY (lower(a.name) = lower($4)) DESC, a.name LIMIT $5`,
        [`%${q.replace(/[%_\\]/g, '\\$&')}%`, country || null, type || null, q, limit]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Search failed.'); }
  });

  // Areas near a map point, closest first. A bounding box prefilter keeps it index-friendly.
  router.get('/areas/nearby', async (req, res) => {
    const lat = Number(req.query.lat), lng = Number(req.query.lng);
    const radius = Math.min(Number(req.query.radius_km) || 25, 500);
    const { type } = req.query;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return res.status(400).json({ error: 'Valid lat and lng required.' });
    }
    if (type && !AREA_TYPES.includes(type)) return res.status(400).json({ error: 'Invalid type.' });
    const dLat = radius / 111;
    const dLng = radius / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
    try {
      const { rows } = await pool.query(
        `SELECT * FROM (
           SELECT ${AREA_COLS}, ${HAVERSINE} AS distance_km
           FROM areas a
           WHERE a.is_active AND a.lat BETWEEN $3 AND $4 AND a.lng BETWEEN $5 AND $6
             AND ($7::area_type IS NULL OR a.type = $7::area_type)
         ) t WHERE distance_km <= $8 ORDER BY distance_km LIMIT 50`,
        [lat, lng, lat - dLat, lat + dLat, lng - dLng, lng + dLng, type || null, radius]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Nearby lookup failed.'); }
  });

  // Areas inside a map viewport: /areas/bbox?min_lat=&min_lng=&max_lat=&max_lng=
  router.get('/areas/bbox', async (req, res) => {
    const [minLat, minLng, maxLat, maxLng] = ['min_lat', 'min_lng', 'max_lat', 'max_lng'].map((k) => Number(req.query[k]));
    if (![minLat, minLng, maxLat, maxLng].every(Number.isFinite)) return res.status(400).json({ error: 'min_lat, min_lng, max_lat, max_lng required.' });
    const { type } = req.query;
    if (type && !AREA_TYPES.includes(type)) return res.status(400).json({ error: 'Invalid type.' });
    try {
      const { rows } = await pool.query(
        `SELECT ${AREA_COLS} FROM areas a
         WHERE a.is_active AND a.lat BETWEEN $1 AND $3 AND a.lng BETWEEN $2 AND $4
           AND ($5::area_type IS NULL OR a.type = $5::area_type)
         ORDER BY a.type, a.name LIMIT 500`,
        [minLat, minLng, maxLat, maxLng, type || null]);
      res.json(rows);
    } catch (err) { fail(res, err, 'Viewport lookup failed.'); }
  });

  router.get('/areas/:id', async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Invalid id.' });
    try {
      const area = (await pool.query(`SELECT ${AREA_COLS} FROM areas a WHERE a.id = $1`, [req.params.id])).rows[0];
      if (!area) return res.status(404).json({ error: 'Area not found.' });
      const path = (await pool.query(
        `WITH RECURSIVE up AS (
           SELECT id, parent_id, type, name, 0 AS depth FROM areas WHERE id = $1
           UNION ALL SELECT a.id, a.parent_id, a.type, a.name, up.depth + 1 FROM areas a JOIN up ON a.id = up.parent_id)
         SELECT id, type, name FROM up ORDER BY depth DESC`, [req.params.id])).rows;
      const country = (await pool.query(`SELECT ${COUNTRY_COLS} FROM countries WHERE id = $1`, [area.country_id])).rows[0];
      res.json({ ...area, country, path });
    } catch (err) { fail(res, err, 'Failed to load area.'); }
  });

  // ---- Admin ----
  router.post('/areas', requireAuth, requireRole('admin'), async (req, res) => {
    const { country_iso2, parent_id, type, name } = req.body;
    if (!country_iso2 || !AREA_TYPES.includes(type) || !name) return res.status(400).json({ error: 'country_iso2, type and name required.' });
    if (parent_id && !UUID.test(parent_id)) return res.status(400).json({ error: 'Invalid parent_id.' });
    try {
      const { rows } = await pool.query(
        `INSERT INTO areas (country_id, parent_id, type, name, slug, lat, lng, min_lat, min_lng, max_lat, max_lng, default_zoom)
         SELECT c.id, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12 FROM countries c WHERE c.iso2 = UPPER($1)
         RETURNING id, name, slug, type`,
        [country_iso2, parent_id || null, type, name, slugify(name), num(req.body.lat), num(req.body.lng),
          num(req.body.min_lat), num(req.body.min_lng), num(req.body.max_lat), num(req.body.max_lng), num(req.body.default_zoom)]);
      rows[0] ? res.status(201).json(rows[0]) : res.status(404).json({ error: 'Country not found.' });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Area already exists under that parent.' });
      if (err.code === '23503' || err.code === '23514') return res.status(400).json({ error: 'Invalid parent or coordinates.' });
      fail(res, err, 'Failed to create area.');
    }
  });

  router.patch('/areas/:id', requireAuth, requireRole('admin'), async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Invalid id.' });
    const fields = ['name', 'lat', 'lng', 'min_lat', 'min_lng', 'max_lat', 'max_lng', 'default_zoom', 'is_active'].filter((f) => f in req.body);
    if (!fields.length) return res.status(400).json({ error: 'Nothing to update.' });
    try {
      const set = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
      const { rowCount } = await pool.query(`UPDATE areas SET ${set} WHERE id = $1`, [req.params.id, ...fields.map((f) => req.body[f])]);
      rowCount ? res.json({ success: true }) : res.status(404).json({ error: 'Area not found.' });
    } catch (err) {
      if (err.code === '23514' || err.code === '22P02') return res.status(400).json({ error: 'Invalid value.' });
      fail(res, err, 'Failed to update area.');
    }
  });

  return router;
};
