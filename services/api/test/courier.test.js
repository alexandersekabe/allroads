const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { Pool } = require('pg');
const createCourier = require('../courier');

test('courier applications require opt-in, a registered vehicle and staff-verified consent', {
  skip: !process.env.TEST_DATABASE_URL && 'Set TEST_DATABASE_URL to an isolated test PostgreSQL database.',
}, async () => {
  const schema = `courier_test_${crypto.randomBytes(8).toString('hex')}`;
  const root = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let pool;
  let server;
  try {
    await root.query(`CREATE SCHEMA ${schema}`);
    pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, options: `-c search_path=${schema}` });
    await pool.query(`
      CREATE TABLE users (id uuid PRIMARY KEY, full_name text, email text, phone_number text);
      CREATE TABLE vehicles (id uuid PRIMARY KEY, license_plate text, owner_id uuid, driver_id uuid, is_active boolean);
    `);
    await pool.query(fs.readFileSync(path.join(__dirname, '../db/migrations/005_courier_driver_applications.sql'), 'utf8'));
    const driver = crypto.randomUUID(), admin = crypto.randomUUID(), other = crypto.randomUUID(), vehicle = crypto.randomUUID();
    await pool.query('INSERT INTO users (id, full_name) VALUES ($1, $2), ($3, $4), ($5, $6)',
      [driver, 'Driver', admin, 'Admin', other, 'Other']);
    const auth = {
      requireAuth: (req, res, next) => { req.user = { id: req.headers['x-test-user'], roles: (req.headers['x-test-role'] || '').split(',') }; next(); },
      requireRole: (role) => (req, res, next) => req.user.roles.includes(role) ? next() : res.status(403).json({ error: 'Insufficient permissions.' }),
    };
    const app = express();
    app.use(express.json());
    app.use('/courier', createCourier(pool, auth));
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const base = `http://127.0.0.1:${server.address().port}/courier`;
    const request = async (method, endpoint, user, role, body) => {
      const res = await fetch(`${base}${endpoint}`, {
        method, headers: { 'Content-Type': 'application/json', 'x-test-user': user, 'x-test-role': role },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, data: await res.json() };
    };
    const application = { vehicle_plate: 'NW 123', vehicle_details: 'Bakkie', owner_name: 'Owner', opt_in: true,
      routes: [{ origin: 'Mahikeng', destination: 'Zeerust' }] };

    assert.equal((await request('POST', '/application', driver, '', { ...application, opt_in: false })).status, 400);
    assert.equal((await request('POST', '/application', driver, '', { ...application, routes: [application.routes[0], application.routes[0]] })).status, 400);
    const submitted = await request('POST', '/application', driver, '', application);
    assert.equal(submitted.status, 201);
    assert.equal((await request('POST', '/application', driver, '', application)).status, 409);
    assert.equal((await request('GET', '/application', other, '')).data, null);
    assert.equal((await request('GET', '/admin/applications', driver, '')).status, 403);
    const reviewPath = `/admin/applications/${submitted.data.id}/review`;
    assert.equal((await request('POST', reviewPath, driver, '', { action: 'approve', owner_consent_verified: true })).status, 403);
    assert.equal((await request('POST', reviewPath, admin, 'admin', { action: 'approve' })).status, 400);
    assert.equal((await request('POST', reviewPath, admin, 'admin', { action: 'approve', owner_consent_verified: true })).status, 409);
    await pool.query('INSERT INTO vehicles (id, license_plate, owner_id, driver_id, is_active) VALUES ($1, $2, $3, $3, false)', [vehicle, 'NW 123', driver]);
    assert.equal((await request('POST', reviewPath, admin, 'admin', { action: 'approve', owner_consent_verified: true })).status, 409);
    await pool.query('UPDATE vehicles SET is_active = true WHERE id = $1', [vehicle]);
    assert.equal((await request('POST', reviewPath, admin, 'admin', { action: 'approve', owner_consent_verified: true })).status, 200);
    assert.equal((await request('POST', reviewPath, admin, 'admin', { action: 'reject' })).status, 409);
    const saved = await request('GET', '/application', driver, '');
    assert.equal(saved.data.status, 'approved');
    assert.deepEqual(saved.data.routes, application.routes);
    const record = (await pool.query('SELECT vehicle_id, reviewed_by, owner_consent_verified_at FROM courier_driver_applications WHERE id = $1', [submitted.data.id])).rows[0];
    assert.equal(record.vehicle_id, vehicle);
    assert.equal(record.reviewed_by, admin);
    assert.ok(record.owner_consent_verified_at);

    const second = await request('POST', '/application', other, '', application);
    assert.equal(second.status, 201);
    assert.equal((await request('POST', `/admin/applications/${second.data.id}/review`, admin, 'admin', { action: 'reject' })).status, 200);
    assert.equal((await request('POST', '/application', other, '', { ...application, routes: [{ origin: 'Lichtenburg', destination: 'Zeerust' }] })).status, 201);
    const resubmitted = await request('GET', '/application', other, '');
    assert.equal(resubmitted.data.status, 'pending');
    assert.deepEqual(resubmitted.data.routes, [{ origin: 'Lichtenburg', destination: 'Zeerust' }]);
  } finally {
    if (server) await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
    if (pool) await pool.end();
    await root.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await root.end();
  }
});
