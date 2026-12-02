import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { fileURLToPath } from 'node:url';
import { getQuotes, symbolPattern } from './priceService.js';

const app = express();
app.disable('x-powered-by');
const frontendOrigin = process.env.FRONTEND_ORIGIN;
app.use('/api', (req, res, next) => {
  if (!frontendOrigin) return next();
  res.vary('Origin');
  if (req.get('Origin') !== frontendOrigin) return next();
  res.set('Access-Control-Allow-Origin', frontendOrigin);
  if (req.method !== 'OPTIONS') return next();
  res.set('Access-Control-Allow-Methods', 'GET, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.sendStatus(204);
});
app.use('/api', express.json({ limit: '8kb' }), (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const sections = ['long', 'mid', 'short'];
const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/quotes', async (req, res) => {
  const raw = req.query.symbols ?? '';
  if (typeof raw !== 'string' || raw.length > 800) return res.status(400).json({ error: 'Invalid symbols.' });
  const symbols = raw ? raw.split(',') : [];
  if (symbols.length > 30 || symbols.some(symbol => !symbolPattern.test(symbol))) {
    return res.status(400).json({ error: 'Request up to 30 valid NSE symbols.' });
  }
  res.json(await getQuotes(symbols));
});

const searches = new Map();
app.get('/api/symbols', async (req, res) => {
  const query = req.query.q;
  if (typeof query !== 'string' || !/^[A-Z0-9 &.-]{2,28}$/i.test(query)) return res.json([]);
  const cached = searches.get(query);
  if (cached && Date.now() - cached.at < 300_000) return res.json(cached.result);
  try {
    const search = new URL('https://query1.finance.yahoo.com/v1/finance/search');
    search.search = new URLSearchParams({ q: query, quotesCount: '18', newsCount: '0' });
    const response = await fetch(search, {
      signal: AbortSignal.timeout(4_000), headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!response.ok) throw new Error('Search unavailable');
    const payload = await response.json();
    const result = (payload.quotes || []).flatMap(row => {
      if (!row.symbol?.endsWith('.NS')) return [];
      const symbol = row.symbol.slice(0, -3);
      return symbolPattern.test(symbol) ? [{ symbol, name: row.shortname || row.longname || symbol }] : [];
    });
    searches.set(query, { at: Date.now(), result });
    if (searches.size > 500) searches.delete(searches.keys().next().value);
    res.json(result);
  } catch {
    res.status(503).json({ error: 'Symbol search is temporarily unavailable.' });
  }
});

app.use('/api/stocks', async (req, res, next) => {
  if (!url || !key) return res.status(503).json({ error: 'Configure Supabase to enable account storage.' });
  const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: 'Sign in to access your watchlist.' });
  const db = createClient(url, key, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  req.db = db;
  req.userId = data.user.id;
  next();
});

app.get('/api/stocks', async (req, res) => {
  const { data, error } = await req.db.from('stocks').select('*').eq('user_id', req.userId);
  if (error) return res.status(502).json({ error: 'Could not load your watchlist.' });
  res.json(data);
});

app.param('section', (req, res, next, section) =>
  sections.includes(section) ? next() : res.status(400).json({ error: 'Invalid horizon.' }));
app.param('position', (req, res, next, position) =>
  /^(?:[1-9]|10)$/.test(position) ? next() : res.status(400).json({ error: 'Invalid row.' }));

app.put('/api/stocks/:section/:position', async (req, res) => {
  const { symbol, entry_price, target, stop_loss, time_frame } = req.body || {};
  const validMoney = value => typeof value === 'number' && Number.isFinite(value) && value > 0 &&
    value < 1e12 && Number(value.toFixed(2)) === value;
  if (typeof symbol !== 'string' || !symbolPattern.test(symbol) ||
      ![entry_price, target, stop_loss].every(validMoney) ||
      stop_loss >= entry_price || target <= entry_price ||
      typeof time_frame !== 'string' || !time_frame.trim() || time_frame.trim().length > 40) {
    return res.status(400).json({ error: 'Enter a valid symbol and time frame, with Stop Loss < Entry Price < Target.' });
  }
  const { data, error } = await req.db.from('stocks').upsert({
    user_id: req.userId, section: req.params.section, row_position: Number(req.params.position),
    symbol, entry_price, target, stop_loss, time_frame: time_frame.trim(),
  }, { onConflict: 'user_id,section,row_position' }).select().single();
  if (error) return res.status(502).json({ error: 'Could not save this stock.' });
  res.json(data);
});

app.delete('/api/stocks/:section/:position', async (req, res) => {
  const { error } = await req.db.from('stocks').delete().eq('user_id', req.userId)
    .eq('section', req.params.section).eq('row_position', Number(req.params.position));
  if (error) return res.status(502).json({ error: 'Could not delete this stock.' });
  res.sendStatus(204);
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }));
app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.status(error.status === 400 ? 400 : 500).json({
    error: error.status === 400 ? 'Invalid request body.' : 'The service is temporarily unavailable.',
  });
});
app.listen(process.env.PORT || 3001, () => console.log('Multibagger server ready'));
