require('dotenv').config({ quiet: true });
const { Pool } = require('pg');

// Usage: npm run make-admin -- <email-or-phone>
const id = process.argv[2];
if (!id) { console.error('Usage: npm run make-admin -- <email-or-phone>'); process.exit(1); }

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.query('SELECT id FROM users WHERE email = LOWER($1) OR phone_number = $1', [id])
  .then(async ({ rows }) => {
    if (!rows[0]) throw new Error('User not found.');
    await pool.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin') ON CONFLICT DO NOTHING`, [rows[0].id]);
    console.log('admin role granted');
  })
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => pool.end());
