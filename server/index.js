import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { fileURLToPath } from 'node:url';
import { getQuotes } from './priceService.js';
import { cleanStock, planImport, sections, symbolPattern } from '../shared/watchlist.js';
import bundledWatchlist from '../src/public-watchlist.json' with { type: 'json' };

import { registerAdmin, requireAdmin } from './admin.js';

const app = express();
app.disable('x-powered-by');
const frontendOrigin = process.env.FRONTEND_ORIGIN;
app.use('/api', (req, res, next) => {
  if (!frontendOrigin) return next();
  res.vary('Origin');
  if (req.get('Origin') !== frontendOrigin) return next();
  res.set('Access-Control-Allow-Origin', frontendOrigin);
  if (req.method !== 'OPTIONS') return next();
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.sendStatus(204);
});
app.use('/api', express.json({ limit: '24kb' }), (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const database = url && key ? createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}) : null;

registerAdmin(app, Boolean(database));
const table = () => database.from('public_watchlist');
function requireDatabase(req, res, next) {
  if (!database) return res.status(503).json({ error: 'Shared watchlist storage is not configured.' });
  next();
}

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

app.get('/api/stocks', async (req, res) => {
  if (!database) return res.json(planImport(bundledWatchlist, []).added);
  const { data, error } = await table().select('*').order('row_position');
  if (error) {
    console.error('Shared watchlist read failed', error.code || 'unknown');
    return res.status(502).json({ error: 'Could not load the shared watchlist.' });
  }
  res.json(data);
});

app.param('section', (req, res, next, section) =>
  sections.includes(section) ? next() : res.status(400).json({ error: 'Invalid horizon.' }));
app.param('position', (req, res, next, position) =>
  /^(?:[1-9]|10)$/.test(position) ? next() : res.status(400).json({ error: 'Invalid row.' }));

app.put('/api/stocks/:section/:position', requireAdmin, requireDatabase, async (req, res) => {
  let stock;
  try { stock = cleanStock(req.body); }
  catch (error) { return res.status(400).json({ error: error.message }); }
  const { data, error } = await table().upsert({
    ...stock, section: req.params.section, row_position: Number(req.params.position),
  }, { onConflict: 'section,row_position' }).select().single();
  if (error) {
    console.error('Shared watchlist save failed', error.code || 'unknown');
    return res.status(502).json({ error: 'Could not save this stock.' });
  }
  res.json(data);
});

app.delete('/api/stocks/:section/:position', requireAdmin, requireDatabase, async (req, res) => {
  const { error } = await table().delete()
    .eq('section', req.params.section).eq('row_position', Number(req.params.position));
  if (error) {
    console.error('Shared watchlist delete failed', error.code || 'unknown');
    return res.status(502).json({ error: 'Could not delete this stock.' });
  }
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
