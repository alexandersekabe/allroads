const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { sendSms, generateOtp, devCode } = require('./sms');

const isProd = process.env.NODE_ENV === 'production';
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  if (isProd) throw new Error('JWT_SECRET must be set in production.');
  JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('JWT_SECRET not set: using a temporary secret, tokens reset on restart.');
}

const ACCESS_TTL = '15m';
const REFRESH_DAYS = 30;
const OTP_TTL_MIN = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_REQUESTS = 3;

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const normalizePhone = (p) => {
  const v = String(p || '').replace(/[\s\-()]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(v) ? v : null;
};

// Small in-memory limiter for credential endpoints (per IP + route).
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    arr.push(now);
    hits.set(key, arr);
    next();
  };
}

module.exports = function createAuth(pool) {
  const router = express.Router();

  const getRoles = async (userId) =>
    (await pool.query('SELECT role FROM user_roles WHERE user_id = $1', [userId])).rows.map((r) => r.role);

  async function issueTokens(user, device) {
    const roles = await getRoles(user.id);
    const accessToken = jwt.sign({ sub: user.id, roles }, JWT_SECRET, { expiresIn: ACCESS_TTL });
    const refreshToken = crypto.randomBytes(48).toString('base64url');
    await pool.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, device, expires_at)
       VALUES ($1, $2, $3, NOW() + make_interval(days => $4))`,
      [user.id, sha256(refreshToken), device || null, REFRESH_DAYS],
    );
    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
    return { accessToken, refreshToken, user: publicUser(user, roles) };
  }

  const publicUser = (u, roles) => ({
    id: u.id, full_name: u.full_name, email: u.email, phone_number: u.phone_number,
    country_id: u.country_id, home_area_id: u.home_area_id, photo_url: u.photo_url || null, roles,
  });

  async function requireAuth(req, res, next) {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!m) return res.status(401).json({ error: 'Authentication required.' });
    try {
      const payload = jwt.verify(m[1], JWT_SECRET);
      const { rows } = await pool.query('SELECT id, is_active FROM users WHERE id = $1', [payload.sub]);
      if (!rows[0] || !rows[0].is_active) return res.status(401).json({ error: 'Account disabled.' });
      req.user = { id: rows[0].id, roles: await getRoles(rows[0].id) };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token.' });
    }
  }

  const requireRole = (...allowed) => (req, res, next) =>
    req.user.roles.some((r) => allowed.includes(r)) ? next() : res.status(403).json({ error: 'Insufficient permissions.' });

  // ---- Phone OTP ----
  router.post('/otp/request', limit(10, 10 * 60 * 1000), async (req, res) => {
    const phone = normalizePhone(req.body.phone);
    if (!phone) return res.status(400).json({ error: 'Phone must be in international format, e.g. +27821234567.' });
    try {
      const recent = await pool.query(
        `SELECT COUNT(*)::int AS n FROM auth_otps WHERE phone = $1 AND created_at > NOW() - INTERVAL '10 minutes'`, [phone]);
      if (recent.rows[0].n >= OTP_MAX_REQUESTS) return res.status(429).json({ error: 'Too many codes requested. Try later.' });
      const code = generateOtp();
      await pool.query(
        `INSERT INTO auth_otps (phone, code_hash, expires_at) VALUES ($1, $2, NOW() + make_interval(mins => $3))`,
        [phone, sha256(`${phone}:${code}`), OTP_TTL_MIN]);
      await sendSms(phone, `Your AllRoads code is ${code}. It expires in ${OTP_TTL_MIN} minutes.`);
      res.json({ success: true, expires_in: OTP_TTL_MIN * 60, ...(devCode ? { dev_code: devCode } : {}) });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to send code.' });
    }
  });

  router.post('/otp/verify', limit(20, 10 * 60 * 1000), async (req, res) => {
    const phone = normalizePhone(req.body.phone);
    const code = String(req.body.code || '');
    if (!phone || !/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Phone and 6-digit code required.' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT * FROM auth_otps WHERE phone = $1 AND consumed_at IS NULL AND expires_at > NOW()
         ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [phone]);
      const otp = rows[0];
      if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Code expired or not found. Request a new one.' });
      }
      const ok = crypto.timingSafeEqual(Buffer.from(otp.code_hash), Buffer.from(sha256(`${phone}:${code}`)));
      if (!ok) {
        await client.query('UPDATE auth_otps SET attempts = attempts + 1 WHERE id = $1', [otp.id]);
        await client.query('COMMIT');
        return res.status(400).json({ error: 'Incorrect code.' });
      }
      await client.query('UPDATE auth_otps SET consumed_at = NOW() WHERE id = $1', [otp.id]);

      let user = (await client.query('SELECT * FROM users WHERE phone_number = $1', [phone])).rows[0];
      if (user && !user.is_active) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'Account disabled.' });
      }
      if (!user) {
        const countryId = req.body.country_iso2
          ? (await client.query('SELECT id FROM countries WHERE iso2 = $1', [String(req.body.country_iso2).toUpperCase()])).rows[0]?.id
          : null;
        user = (await client.query(
          `INSERT INTO users (full_name, phone_number, role, phone_verified_at, country_id)
           VALUES ($1, $2, 'passenger', NOW(), $3) RETURNING *`,
          [String(req.body.full_name || 'New user').slice(0, 120), phone, countryId])).rows[0];
        await client.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'passenger')`, [user.id]);
      } else if (!user.phone_verified_at) {
        await client.query('UPDATE users SET phone_verified_at = NOW() WHERE id = $1', [user.id]);
      }
      await client.query('COMMIT');
      res.json(await issueTokens(user, req.body.device));
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(err);
      res.status(500).json({ error: 'Verification failed.' });
    } finally {
      client.release();
    }
  });

  // ---- Email + password ----
  router.post('/register', limit(10, 15 * 60 * 1000), async (req, res) => {
    const { full_name, email, password, country_iso2 } = req.body;
    const phone = normalizePhone(req.body.phone);
    if (!full_name || !/^\S+@\S+\.\S+$/.test(email || '') || !phone || String(password || '').length < 8) {
      return res.status(400).json({ error: 'full_name, valid email, international phone and password (8+ chars) required.' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const countryId = country_iso2
        ? (await client.query('SELECT id FROM countries WHERE iso2 = $1', [String(country_iso2).toUpperCase()])).rows[0]?.id
        : null;
      const hash = await bcrypt.hash(password, 12);
      const user = (await client.query(
        `INSERT INTO users (full_name, email, phone_number, role, password_hash, country_id)
         VALUES ($1, LOWER($2), $3, 'passenger', $4, $5) RETURNING *`,
        [String(full_name).slice(0, 120), email, phone, hash, countryId])).rows[0];
      await client.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'passenger')`, [user.id]);
      await client.query('COMMIT');
      res.status(201).json(await issueTokens(user, req.body.device));
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      if (err.code === '23505') return res.status(409).json({ error: 'Email or phone already registered.' });
      console.error(err);
      res.status(500).json({ error: 'Registration failed.' });
    } finally {
      client.release();
    }
  });

  router.post('/login', limit(10, 15 * 60 * 1000), async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required.' });
    try {
      const user = (await pool.query('SELECT * FROM users WHERE email = LOWER($1)', [email])).rows[0];
      const ok = user && user.password_hash && (await bcrypt.compare(password, user.password_hash));
      if (!ok || !user.is_active) return res.status(401).json({ error: 'Invalid credentials.' });
      res.json(await issueTokens(user, req.body.device));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Login failed.' });
    }
  });

  // ---- Session ----
  router.post('/refresh', async (req, res) => {
    const token = req.body.refreshToken;
    if (!token) return res.status(400).json({ error: 'refreshToken required.' });
    try {
      const { rows } = await pool.query(
        `UPDATE refresh_tokens SET revoked_at = NOW()
         WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW() RETURNING user_id, device`, [sha256(token)]);
      if (!rows[0]) return res.status(401).json({ error: 'Invalid refresh token.' });
      const user = (await pool.query('SELECT * FROM users WHERE id = $1 AND is_active', [rows[0].user_id])).rows[0];
      if (!user) return res.status(401).json({ error: 'Account disabled.' });
      res.json(await issueTokens(user, rows[0].device));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Refresh failed.' });
    }
  });

  router.post('/logout', async (req, res) => {
    if (req.body.refreshToken) {
      await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
        [sha256(req.body.refreshToken)]).catch(() => {});
    }
    res.json({ success: true });
  });

  router.get('/me', requireAuth, async (req, res) => {
    const user = (await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id])).rows[0];
    res.json(publicUser(user, req.user.roles));
  });

  return { router, requireAuth, requireRole };
};
