require('dotenv').config({ quiet: true });
const { Pool } = require('pg');

// Sample operators and planned trips for development. Re-running replaces earlier sample data
// and moves the departures forward so there are always upcoming trips.
const DOMAIN = '@sample.allroads.local';

const DRIVERS = [
  ['Thabo Mokoena', 'thabo', '+27710000001', 'taxi', 'Toyota Quantum', 'GP 101 AR', 15],
  ['Lindiwe Nkosi', 'lindiwe', '+27710000002', 'maxi_taxi', 'Toyota HiAce', 'GP 202 AR', 14],
  ['Greyline Express', 'greyline', '+27710000003', 'bus', 'Scania Touring', 'GP 303 AR', 60],
  ['Pieter van Wyk', 'pieter', '+27710000004', 'taxi', 'Hyundai H1', 'CA 404 AR', 9],
  ['Sipho Dlamini', 'sipho', '+27710000005', 'bakkie', 'Isuzu D-Max', 'ND 505 AR', 3],
  ['Cape Coaches', 'capecoaches', '+27710000006', 'bus', 'Volvo 9700', 'CA 606 AR', 55],
];

// driver key, from, to, vehicle, days ahead, hour, minute, seats, price, notes
const TRIPS = [
  ['thabo', 'Pretoria', 'Johannesburg', 'taxi', 1, 6, 30, 6, 90, 'Door to door pickup in Pretoria CBD'],
  ['thabo', 'Pretoria', 'Johannesburg', 'taxi', 2, 7, 0, 5, 90, null],
  ['lindiwe', 'Pretoria', 'Johannesburg', 'maxi_taxi', 1, 5, 45, 10, 55, 'Leaves from Bosman rank when full'],
  ['greyline', 'Pretoria', 'Johannesburg', 'bus', 1, 8, 0, 40, 120, 'Air conditioned, luggage included'],
  ['greyline', 'Pretoria', 'Johannesburg', 'bus', 3, 17, 30, 38, 120, null],
  ['thabo', 'Johannesburg', 'Pretoria', 'taxi', 1, 16, 30, 4, 90, null],
  ['greyline', 'Johannesburg', 'Pretoria', 'bus', 2, 18, 0, 40, 120, null],
  ['lindiwe', 'Soweto', 'Sandton', 'maxi_taxi', 1, 6, 15, 12, 40, 'Weekday commuter run'],
  ['lindiwe', 'Mamelodi', 'Pretoria', 'maxi_taxi', 1, 6, 0, 12, 30, null],
  ['greyline', 'Johannesburg', 'Durban', 'bus', 2, 20, 0, 35, 450, 'Overnight service'],
  ['greyline', 'Durban', 'Johannesburg', 'bus', 3, 20, 0, 35, 450, 'Overnight service'],
  ['pieter', 'Cape Town', 'Gqeberha', 'taxi', 4, 6, 0, 3, 700, 'Long distance, two stops'],
  ['capecoaches', 'Cape Town', 'Gqeberha', 'bus', 2, 21, 0, 45, 520, null],
  ['capecoaches', 'Cape Town', 'Johannesburg', 'bus', 3, 12, 0, 40, 850, null],
  ['sipho', 'Durban', 'Johannesburg', 'bakkie', 2, 5, 0, null, 1800, 'Haulage up to 1000 kg, whole load'],
  ['sipho', 'Pretoria', 'Johannesburg', 'bakkie', 1, 9, 0, null, 650, 'Furniture and small moves'],
];

async function seedTrips(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM users WHERE email LIKE $1`, [`%${DOMAIN}`]);

    const ids = {};
    for (const [name, key, phone, vtype, make, plate, capacity] of DRIVERS) {
      const u = await client.query(
        `INSERT INTO users (full_name, email, phone_number, role, phone_verified_at) VALUES ($1,$2,$3,'driver',NOW()) RETURNING id`,
        [name, `${key}${DOMAIN}`, phone]);
      ids[key] = u.rows[0].id;
      await client.query(`INSERT INTO user_roles (user_id, role) VALUES ($1,'driver')`, [ids[key]]);
      await client.query(
        `INSERT INTO vehicles (driver_id, type, make, license_plate, capacity, is_active) VALUES ($1,$2,$3,$4,$5,true)`,
        [ids[key], vtype, make, plate, capacity]);
      await client.query(
        `INSERT INTO subscriptions (driver_id, start_date, end_date, status, payment_interval)
         VALUES ($1, CURRENT_DATE, CURRENT_DATE + 365, 'active', 'yearly')`, [ids[key]]);
    }

    const areaId = async (name) => {
      const r = await client.query(`SELECT id FROM areas WHERE name = $1 LIMIT 1`, [name]);
      if (!r.rows[0]) throw new Error(`Area "${name}" missing. Run npm run seed first.`);
      return r.rows[0].id;
    };

    for (const [key, from, to, vtype, days, h, m, seats, price, notes] of TRIPS) {
      await client.query(
        `INSERT INTO published_trips (driver_id, vehicle_type, origin_area_id, destination_area_id, departure_time,
           seats_available, price, notes)
         VALUES ($1,$2,$3,$4, date_trunc('day', NOW()) + make_interval(days => $5, hours => $6, mins => $7), $8,$9,$10)`,
        [ids[key], vtype, await areaId(from), await areaId(to), days, h, m, seats, price, notes]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { seedTrips };

if (require.main === module) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  seedTrips(pool)
    .then(() => console.log(`seeded ${DRIVERS.length} sample drivers and ${TRIPS.length} published trips`))
    .catch((e) => { console.error(e.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
