const { spawn } = require('child_process');
const { Pool } = require('pg');
const { migrate } = require('./db/migrate');
const { seed } = require('./db/seed');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDatabase() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  for (let attempt = 1; attempt <= 60; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      return pool;
    } catch (error) {
      if (attempt === 60) throw new Error(`Database unavailable after 60 attempts: ${error.message}`);
      console.log(`Waiting for database (${attempt}/60)...`);
      await delay(1000);
    }
  }
  throw new Error('Database wait loop ended unexpectedly.');
}

async function main() {
  const pool = await waitForDatabase();
  try {
    await migrate(pool);
    if (process.env.SEED_DATABASE === 'true') await seed(pool);
  } finally {
    await pool.end();
  }

  const server = spawn(process.execPath, ['server.js'], { stdio: 'inherit' });
  const forwardSignal = (signal) => server.kill(signal);
  process.on('SIGINT', () => forwardSignal('SIGINT'));
  process.on('SIGTERM', () => forwardSignal('SIGTERM'));
  server.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code ?? 1);
  });
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
