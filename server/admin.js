import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const sessions = new Map();
const sessionLifetime = 60 * 60 * 1000;
const loginWindow = 60_000;
let failures = 0;
let resetAt = 0;

const digest = value => createHash('sha256').update(value).digest();

function sessionToken(req) {
  return req.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
}

export function registerAdmin(app, databaseReady) {
  app.post('/api/admin/session', (req, res) => {
    const password = process.env.ADMIN_PASSWORD;
    if (!password || !databaseReady) return res.status(503).json({ error: 'Admin storage is not configured.' });
    const now = Date.now();
    if (now >= resetAt) {
      resetAt = now + loginWindow;
      failures = 0;
    }
    if (failures >= 12) {
      res.set('Retry-After', String(Math.ceil((resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many attempts. Try again in a minute.' });
    }
    const supplied = typeof req.body?.password === 'string' ? req.body.password : '';
    const valid = timingSafeEqual(digest(password), digest(supplied));
    if (req.body?.username !== 'admin' || !valid) {
      failures++;
      return res.status(401).json({ error: 'Incorrect administrator username or password.' });
    }
    for (const [token, expiry] of sessions) {
      if (expiry <= now) sessions.delete(token);
    }
    if (sessions.size >= 100) sessions.delete(sessions.keys().next().value);
    const token = randomBytes(32).toString('hex');
    sessions.set(token, now + sessionLifetime);
    res.json({ token, expiresAt: now + sessionLifetime });
  });

  app.delete('/api/admin/session', (req, res) => {
    sessions.delete(sessionToken(req));
    res.sendStatus(204);
  });
}

export function requireAdmin(req, res, next) {
  const token = sessionToken(req);
  const expiry = sessions.get(token);
  if (!expiry || expiry <= Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ error: 'Sign in as admin to change the watchlist.' });
  }
  next();
}
