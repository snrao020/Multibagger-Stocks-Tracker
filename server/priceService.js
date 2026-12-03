import { nseQuotes } from './nseQuotes.js';

const ttl = 45_000;
const cache = new Map();
const inFlight = new Map();
const marketClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
});

function timeParts(date) {
  return Object.fromEntries(marketClock.formatToParts(date).map(({ type, value }) => [type, value]));
}

function sessionDate(date) {
  const { year, month, day } = timeParts(date);
  return [year, month, day].join('-');
}

export function marketIsOpen(now = new Date(), holidays = process.env.NSE_HOLIDAYS || '') {
  const { weekday, hour, minute } = timeParts(now);
  const minutes = Number(hour) * 60 + Number(minute);
  return !['Sat', 'Sun'].includes(weekday) &&
    !holidays.split(',').map(value => value.trim()).includes(sessionDate(now)) &&
    minutes >= 555 && minutes < 930;
}

async function yahooBatch(symbols) {
  const url = new URL('https://query1.finance.yahoo.com/v7/finance/spark');
  url.search = new URLSearchParams({
    symbols: symbols.map(symbol => symbol + '.NS').join(','), range: '5d', interval: '5m',
  });
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8_000),
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!response.ok) throw new Error('Quote provider returned ' + response.status);
  const result = (await response.json()).spark?.result;
  if (!Array.isArray(result)) throw new Error('Invalid Yahoo Finance response');
  return result.flatMap(row => {
    const series = row.response?.[0];
    const meta = series?.meta;
    const closes = series?.indicators?.quote?.[0]?.close || [];
    const samples = (series?.timestamp || []).map((time, i) => ({
      time, price: closes[i], date: sessionDate(new Date(time * 1000)),
    })).filter(sample => Number.isFinite(sample.price));
    const latest = samples.at(-1);
    if (!latest) return [];
    const previous = samples.findLast(sample => sample.date !== latest.date);
    const date = meta?.regularMarketTime ? sessionDate(new Date(meta.regularMarketTime * 1000)) : null;
    const useMeta = date === latest.date && Number.isFinite(meta?.regularMarketPrice);
    return [{
      symbol: row.symbol.replace(/\.NS$/, ''),
      source: 'Yahoo Finance',
      price: useMeta ? meta.regularMarketPrice : latest.price,
      previousClose: useMeta && Number.isFinite(meta.previousClose) ? meta.previousClose : previous?.price ?? null,
      updatedAt: new Date((useMeta ? meta.regularMarketTime : latest.time) * 1000).toISOString(),
    }];
  });
}

async function providerBatch(symbols) {
  if (!process.env.QUOTE_PROVIDER_URL) {
    if (process.env.QUOTE_SOURCE === 'yahoo') return yahooBatch(symbols);
    const primary = await nseQuotes(symbols);
    const missing = symbols.filter(symbol => !primary.some(quote => quote.symbol === symbol));
    if (!missing.length) return primary;
    const fallback = await yahooBatch(missing).catch(() => []);
    return [...primary, ...fallback];
  }
  const url = new URL(process.env.QUOTE_PROVIDER_URL);
  url.searchParams.set('symbols', symbols.join(','));
  const token = process.env.QUOTE_PROVIDER_TOKEN;
  const response = await fetch(url, {
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error('Quote gateway returned ' + response.status);
  return (await response.json()).quotes;
}

export async function getQuotes(symbols) {
  const now = Date.now();
  const open = marketIsOpen();
  const requested = [...new Set(symbols)].sort();
  const missing = requested.filter(symbol => {
    const saved = cache.get(symbol);
    return !saved || saved.marketOpen !== open || now - saved.checkedAt >= (open ? ttl : 240_000);
  });
  const pending = new Set(missing.map(symbol => inFlight.get(symbol)).filter(Boolean));
  const fresh = missing.filter(symbol => !inFlight.has(symbol));
  if (fresh.length) {
    const task = (async () => {
      try {
        const answer = await providerBatch(fresh);
        const result = new Map(answer.filter(quote =>
          fresh.includes(quote.symbol) && Number.isFinite(quote.price) &&
          quote.price > 0 && Number.isFinite(Date.parse(quote.updatedAt))
        ).map(quote => [quote.symbol, quote]));
        for (const symbol of fresh) {
          const prior = cache.get(symbol);
          cache.set(symbol, {
            checkedAt: Date.now(), marketOpen: open,
            quote: result.get(symbol) || prior?.quote || null,
            stale: !result.has(symbol),
          });
        }
      } catch {
        for (const symbol of fresh) {
          cache.set(symbol, { checkedAt: Date.now(), marketOpen: open, quote: cache.get(symbol)?.quote || null, stale: true });
        }
      } finally {
        for (const symbol of fresh) inFlight.delete(symbol);
        while (cache.size > 2500) cache.delete(cache.keys().next().value);
      }
    })();
    for (const symbol of fresh) inFlight.set(symbol, task);
    pending.add(task);
  }
  await Promise.all(pending);
  const usedSources = new Set(requested.map(symbol => cache.get(symbol)?.quote?.source));
  const yahooOnly = usedSources.has('Yahoo Finance') && !usedSources.has('NSE official');
  const mixed = usedSources.has('Yahoo Finance') && usedSources.has('NSE official');
  return {
    marketOpen: open,
    provider: process.env.QUOTE_PROVIDER_URL ? 'Configured provider' : mixed ? 'NSE and Yahoo Finance · delayed' :
      yahooOnly || process.env.QUOTE_SOURCE === 'yahoo' ? 'Yahoo Finance · delayed' : 'NSE official · delayed 1–3 min',
    incomplete: requested.some(symbol => !cache.get(symbol)?.quote || cache.get(symbol)?.stale),
    quotes: requested.flatMap(symbol => {
      const item = cache.get(symbol);
      if (!item?.quote) return [];
      return [{ ...item.quote, stale: item.stale }];
    }),
  };
}
