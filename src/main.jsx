import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import {
  Activity, ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, CandlestickChart,
  ChevronDown, CircleHelp, Layers3, LockKeyhole, LogIn, Plus, Pencil,
  ShieldCheck, Target, Upload, X, Zap,
} from 'lucide-react';
import { companies, horizons, removeLegacySamples } from './data';
import { cleanStock, planImport, slots } from '../shared/watchlist';
import publicWatchlist from './public-watchlist.json';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const appBase = new URL(import.meta.env.BASE_URL, location.origin);
const apiOrigin = (import.meta.env.VITE_API_ORIGIN || '').replace(/\/$/, '');
const apiEnabled = import.meta.env.VITE_STATIC_HOST !== 'true' || Boolean(apiOrigin);
const auth = apiEnabled && url && key ? createClient(url, key) : null;
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const tableColumns = [
  ['Stock Name', 'Stock'], ['LTP', 'LTP'], ['Entry Price', 'Entry'],
  ['Target', 'Target'], ['Stop Loss', 'Stop Loss'],
];
const iconByHorizon = { long: Layers3, mid: Target, short: Zap };
const localKey = 'multibagger:watchlist:v3';
const previousLocalKey = 'multibagger:watchlist';
const legacyLocalKey = 'multibagger:demo';

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function write(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch { /* Storage may be unavailable in private browsing. */ }
}
function readLocalStocks() {
  const saved = read(localKey, null);
  if (Array.isArray(saved)) return saved;

  const prior = read('multibagger:watchlist:v2', null);
  if (Array.isArray(prior)) {
    const original = publicWatchlist.find(row => row.symbol === 'SAILIFE');
    return prior.map(row => row.symbol === original.symbol && row.section === original.section &&
      Number(row.target) === original.target && !row.extra_targets?.length
      ? { ...row, extra_targets: original.extra_targets } : row);
  }

  const existing = read(previousLocalKey, removeLegacySamples(read(legacyLocalKey, [])));
  const restored = Array.isArray(existing) ? existing : [];
  const defaults = horizons.flatMap(({ id }) => {
    const rows = restored.filter(row => row.section === id);
    const freeSlots = slots.filter(slot => !rows.some(row => row.row_position === slot)).length;
    return publicWatchlist.filter(row => row.section === id &&
      !restored.some(savedRow => savedRow.symbol === row.symbol)).slice(0, freeSlots);
  });
  return defaults.length ? [...restored, ...planImport(defaults, restored).added] : restored;
}
async function api(path, token, options = {}) {
  const response = await fetch(apiOrigin + '/api' + path, {
    ...options,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The request failed.');
  return data;
}

function PriceAmount({ value }) {
  const parts = rupees.formatToParts(value);
  return <strong className="price-amount" aria-label={rupees.format(value)}>
    {parts.map((part, index) => part.type === 'currency'
      ? <span className="price-currency" key={index}>{part.value}</span> : part.value)}
  </strong>;
}

function Percent({ value, arrows = false }) {
  if (!Number.isFinite(value)) return null;
  const Icon = value < 0 ? ArrowDown : ArrowUp;
  return <small className={value < 0 ? 'negative' : value > 0 ? 'positive' : 'muted'}>
    {arrows && value !== 0 && <Icon size={11} aria-hidden="true" />}
    {value > 0 ? '+' : ''}{value.toFixed(2)}%
  </small>;
}
const change = (value, base) => Number.isFinite(value) && Number(base) > 0 ?
  (value / Number(base) - 1) * 100 : null;

function Dialog({ title, onClose, children, busy = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => {
    event.preventDefault();
    if (!busy) onClose();
  }}>
    <div className="dialog-heading"><h2 id="dialog-title">{title}</h2>
      <button type="button" className="icon-button" aria-label="Close" onClick={onClose} disabled={busy}><X size={20} /></button>
    </div>
    {children}
  </dialog>;
}

function EditDialog({ selection, onClose, onSave, onDelete }) {
  const { horizon, position, row } = selection;
  const [symbol, setSymbol] = useState(row?.symbol || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  useEffect(() => {
    const query = symbol.trim();
    setSuggestions([]);
    if (!apiEnabled || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api('/symbols?q=' + encodeURIComponent(query), null, { signal: controller.signal })
        .then(setSuggestions).catch(() => {});
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [symbol]);
  const local = Object.entries(companies).filter(([ticker, name]) =>
    ticker.includes(symbol) || name.toUpperCase().includes(symbol)).slice(0, 16);
  const options = new Map([...local, ...suggestions.map(({ symbol: ticker, name }) => [ticker, name])]);
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const stop = String(form.get('stop_loss')).trim();
      const targets = String(form.get('extra_targets')).trim();
      const stock = cleanStock({
        symbol: symbol.trim().replace(/\.NS$/, ''),
        entry_price: Number(form.get('entry_price')),
        target: Number(form.get('target')),
        stop_loss: stop ? Number(stop) : null,
        time_frame: row?.time_frame || horizon.frame,
        entry_note: String(form.get('entry_note')),
        extra_targets: targets ? targets.split(',').map(Number) : [],
      });
      await onSave({ ...stock, section: horizon.id, row_position: position });
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!confirm) { setConfirm(true); return; }
    setBusy(true);
    setError('');
    try { await onDelete(horizon.id, position); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return <Dialog title={row ? 'Edit stock' : 'Add stock'} onClose={onClose} busy={busy}>
    <p className="dialog-note">{horizon.title} · Slot {position} of 10</p>
    <form onSubmit={submit}>
      <label>NSE stock symbol
        <input required autoFocus list="nse-symbols" value={symbol} maxLength={28} placeholder="e.g. RELIANCE"
          autoComplete="off" onChange={event => setSymbol(event.target.value.toUpperCase())} />
        <datalist id="nse-symbols">{[...options].map(([ticker, name]) =>
          <option key={ticker} value={ticker}>{name}</option>)}</datalist>
      </label>
      <div className="form-prices">
        {[['entry_price', 'Entry price'], ['target', 'Target'], ['stop_loss', 'Stop loss']].map(([name, label]) =>
          <label key={name}>{label} (₹)
            <input type="number" step="0.01" min="0.01" max="999999999999.99" required={name !== 'stop_loss'}
              inputMode="decimal" name={name} defaultValue={row?.[name]} placeholder="0.00" />
          </label>)}
      </div>
      <label>Buy range or condition<input name="entry_note" maxLength={120} defaultValue={row?.entry_note} placeholder="Optional" /></label>
      <label>Additional targets (₹, comma-separated)<input name="extra_targets" maxLength={140}
        defaultValue={row?.extra_targets?.join(', ')} placeholder="Optional" /></label>
      {error && <p role="alert" className="notice error">{error}</p>}
      <div className="dialog-actions">
        {row && <button type="button" className="button danger" disabled={busy} onClick={remove}>{confirm ? 'Confirm delete' : 'Delete stock'}</button>}
        <button className="button primary" disabled={busy}>{busy ? 'Working…' : 'Save stock'}</button>
      </div>
    </form>
  </Dialog>;
}

function SignIn({ onClose }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function signIn(email) {
    setBusy(true);
    setError(false);
    setMessage('');
    try {
      const redirect = appBase.href;
      const result = email
        ? await auth.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } })
        : await auth.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect } });
      if (result.error) throw result.error;
      if (email) setMessage('Check your inbox for a sign-in link.');
    } catch (problem) {
      setError(true);
      setMessage(problem.message);
    } finally { setBusy(false); }
  }
  return <Dialog title="Sign in" onClose={onClose} busy={busy}>
    <p className="dialog-note">Access your private watchlist on any device.</p>
    {auth ? <form onSubmit={event => {
      event.preventDefault();
      signIn(new FormData(event.currentTarget).get('email'));
    }}>
      <label>Email address<input required autoFocus type="email" name="email" autoComplete="email" placeholder="you@example.com" /></label>
      <button className="button primary full" disabled={busy}>Email me a sign-in link</button>
      <button className="button full" type="button" disabled={busy} onClick={() => signIn()}>Continue with Google</button>
      {message && <p role={error ? 'alert' : 'status'} className={'notice ' + (error ? 'error' : '')}>{message}</p>}
    </form> : <p className="notice">Connect the API and Supabase using the README to enable email and Google sign-in.</p>}
  </Dialog>;
}

function Horizon({ horizon, rows, quotes, expanded, onToggle, onSelect, loading, disabled }) {
  const Icon = iconByHorizon[horizon.id];
  return <section className="horizon">
    <h3><button className="horizon-heading" onClick={onToggle} aria-expanded={expanded}
      aria-controls={'table-' + horizon.id}>
      <span className={'section-icon ' + horizon.color}><Icon size={20} /></span>
      <span className="horizon-names"><strong>{horizon.title}</strong><span>{horizon.span}</span></span>
      <span className="capacity">{rows.length}<span>/10</span></span>
      <ChevronDown className="chevron" size={19} />
    </button></h3>
    <div id={'table-' + horizon.id} className="accordion" inert={!expanded} aria-hidden={!expanded}>
      <div className="accordion-inner">
        <p className="table-swipe-hint" aria-hidden="true">Swipe left for more columns <ArrowRight size={12} /></p>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={horizon.title + ' stock table'}>
          <table>
            <thead><tr>{tableColumns.map(([label, compact]) =>
              <th scope="col" key={label} aria-label={label}>
                <span className="column-full">{label}</span>
                <span className="column-compact" aria-hidden="true">{compact}</span>
              </th>)}</tr></thead>
            <tbody>{slots.map(position => {
              const row = rows.find(item => item.row_position === position);
              const quote = row && quotes[row.symbol];
              const price = quote?.price;
              const state = price >= Number(row?.target) ? 'hit-target' : row?.stop_loss != null && price <= Number(row.stop_loss) ? 'hit-stop' : '';
              return <tr key={position} className={row ? state : 'empty-row'}>
                <th scope="row"><button className={'row-button ' + (row ? 'filled' : '')} disabled={loading || disabled}
                  onClick={() => onSelect({ horizon, position, row })}
                  aria-label={row ? 'Edit ' + row.symbol : 'Add stock in slot ' + position}>
                  {loading ? <span className="skeleton" /> : row ? <>
                    <span className="ticker-icon"><CandlestickChart size={16} /></span>
                    <span className="ticker-label"><strong>{row.symbol}</strong><small>{companies[row.symbol] || 'NSE equity'}</small>
                      {(row.entry_note || row.extra_targets?.length > 0) && <small className="mobile-level-hint">View levels</small>}
                    </span>
                    <Pencil className="row-pencil" size={14} />
                  </> : <><span className="slot-icon"><Plus size={16} /></span><span>Add stock</span></>}
                </button></th>
                <td>{price ? <><PriceAmount value={price} /><Percent value={change(price, quote.previousClose)} arrows />
                  {quote.stale && <small className="muted">Cached</small>}</> : <span className="dash">—</span>}</td>
                <td>{row ? <>
                  <span className="entry-range">{row.entry_note?.replace(/;\s*add level\b.*$/i, '') || rupees.format(row.entry_price)}</span>
                  <Percent value={change(price, row.entry_price)} />
                </> : <span className="dash">—</span>}</td>
                <td>{row ? <>
                  <ul className="target-levels" aria-label="Target prices">
                    {[row.target, ...(row.extra_targets || [])].map(amount =>
                      <li key={amount}><PriceAmount value={amount} /></li>)}
                  </ul>
                  <Percent value={change(Number(row.target), row.entry_price)} />
                </> : <span className="dash">—</span>}</td>
                <td>{row?.stop_loss != null ? <><PriceAmount value={row.stop_loss} /><Percent value={change(Number(row.stop_loss), row.entry_price)} /></> : <span className="dash">—</span>}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </div>
    </div>
  </section>;
}

function App() {
  const [session, setSession] = useState(undefined);
  const [stocks, setStocks] = useState(readLocalStocks);
  const [stocksFor, setStocksFor] = useState(undefined);
  const [expanded, setExpanded] = useState({});
  const [selection, setSelection] = useState(null);
  const [signIn, setSignIn] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [loadingRows, setLoading] = useState(Boolean(auth));
  const [stockError, setStockError] = useState('');
  const [quotes, setQuotes] = useState(null);
  const [quoteError, setQuoteError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [install, setInstall] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState(null);
  const [restoreRows, setRestoreRows] = useState(null);
  const importInput = useRef(null);
  const account = session?.user.id;
  const token = session?.access_token;
  const loading = loadingRows || stocksFor !== account;
  const visible = loading ? [] : stocks;
  const isLocal = !account && !loading;
  const symbolString = [...new Set(visible.map(row => row.symbol))].sort().join(',');
  const displayQuotes = quotes?.bySymbol || {};
  const updates = visible.map(row => displayQuotes[row.symbol]?.updatedAt).filter(Boolean).sort();
  const latest = updates.at(-1);
  const open = quotes?.marketOpen;
  const label = !online ? 'Offline' : open === true ? 'Market hours' : open === false ? 'Market closed' : 'NSE India';
  const dataLabel = !apiEnabled ? 'Quote feed disconnected' : !online ? 'Showing available cached prices' : quoteError ?
    (latest ? 'Quote feed unavailable · showing cached prices' : 'Quote feed unavailable') :
    open === false && latest ? 'Last available close' : quotes?.provider || 'Delayed market data';

  useEffect(() => {
    if (!auth) { setSession(null); return; }
    const { data } = auth.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (next) setSignIn(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const onInstall = event => { event.preventDefault(); setInstall(event); };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, []);

  useEffect(() => {
    if (auth && session === undefined) return;
    setSelection(null);
    setStockError('');
    if (!account) {
      const localStocks = readLocalStocks();
      write(localKey, localStocks);
      setStocks(localStocks);
      setStocksFor(undefined);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setStocks([]);
    setStocksFor(account);
    api('/stocks', token, { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setStocks(rows); }).catch(problem => {
        if (!controller.signal.aborted) setStockError(problem.message);
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [account, revision, session === undefined]);

  useEffect(() => {
    if (!apiEnabled || !online) return;
    let timer;
    const controller = new AbortController();
    async function update() {
      const delay = 45_000;
      try {
        const data = await api('/quotes?symbols=' + encodeURIComponent(symbolString), null, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setQuotes(previous => ({
          ...data, bySymbol: Object.fromEntries(symbolString.split(',').filter(Boolean).flatMap(symbol => {
            const quote = data.quotes.find(item => item.symbol === symbol) ?? previous?.bySymbol[symbol];
            return quote ? [[symbol, quote]] : [];
          })),
        }));
        setQuoteError(data.incomplete);
      } catch {
        if (!controller.signal.aborted) setQuoteError(true);
      } finally {
        if (!controller.signal.aborted) {
          timer = setTimeout(update, delay);
        }
      }
    }
    update();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [symbolString, online]);

  function toggle(id, defaultOpen) {
    setExpanded(current => ({ ...current, [id]: !(current[id] ?? defaultOpen) }));
  }
  useEffect(() => {
    function readRestoreLink() {
      const prefix = '#restore-watchlist=';
      if (!location.hash.startsWith(prefix)) return;
      const encoded = location.hash.slice(prefix.length);
      history.replaceState(history.state, '', location.pathname + location.search);
      try {
        if (encoded.length > 32_000) throw new Error();
        const rows = JSON.parse(decodeURIComponent(encoded));
        planImport(rows, []);
        setImportStatus(null);
        setRestoreRows(rows);
      } catch {
        setRestoreRows(null);
        setImportStatus({ message: 'This watchlist restore link is invalid.', error: true });
      }
    }

    readRestoreLink();
    window.addEventListener('hashchange', readRestoreLink);
    return () => window.removeEventListener('hashchange', readRestoreLink);
  }, []);

  async function importStocks(readRows) {
    setImporting(true);
    setImportStatus(null);
    try {
      const rows = await readRows();
      const result = account ? await api('/stocks/import', token, {
        method: 'POST', body: JSON.stringify(rows),
      }) : planImport(rows, stocks);
      const next = [...stocks, ...result.added];
      if (!account) localStorage.setItem(localKey, JSON.stringify(next));
      setStocks(next);
      setRestoreRows(null);
      setImportStatus({ message: 'Imported ' + result.added.length + ' stocks. Skipped ' + result.skipped + ' already on your watchlist.' });
    } catch (error) { setImportStatus({ message: error.message, error: true }); }
    finally { setImporting(false); }
  }

  function importFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    importStocks(async () => {
      if (file.size > 24_000) throw new Error('Choose a watchlist JSON file under 24 KB.');
      try { return JSON.parse(await file.text()); }
      catch { throw new Error('Choose a valid watchlist JSON file.'); }
    });
  }
  async function save(row) {
    const saved = account ? await api('/stocks/' + row.section + '/' + row.row_position, token, {
      method: 'PUT', body: JSON.stringify(row),
    }) : row;
    const next = [...stocks.filter(item => item.section !== row.section || item.row_position !== row.row_position), saved];
    if (!account) write(localKey, next);
    setStocks(next);
    setSelection(null);
  }
  async function remove(section, position) {
    if (account) await api('/stocks/' + section + '/' + position, token, { method: 'DELETE' });
    const next = stocks.filter(item => item.section !== section || item.row_position !== position);
    if (!account) write(localKey, next);
    setStocks(next);
    setSelection(null);
  }
  const onAccount = async () => {
    if (!account) { setSignIn(true); return; }
    const { error } = await auth.auth.signOut();
    if (error) setStockError(error.message);
  };

  return <>
    <main className="shell main">
      <section className="hero">
        <div className="hero-content">
          <div className="hero-label"><Activity size={15} /> NSE WATCHLIST</div>
          <h1><span>Multibagger</span> Stocks Tracker</h1>
          <p>Trade together, achieve together</p>
        </div>
      </section>

      <section className="watch-heading" aria-labelledby="watchlist-heading">
        <div>
          <h2 id="watchlist-heading">My Watchlist</h2>
          {account && <p><LockKeyhole size={13} /> Private watchlist</p>}
        </div>
        <div className="tracked-count">
          <span>Tracked stocks</span>
          <strong>{loading ? '—' : visible.length}<small> / 30</small></strong>
        </div>
      </section>
      <div className="feed-status" role="status"><span><i className={open && online && !quoteError ? 'live-dot' : ''} />{label} · {dataLabel}</span>
        <span className="feed-currency">Prices in INR</span></div>
      {stockError && <p className="notice error" role="alert">{stockError} <button onClick={() => setRevision(value => value + 1)}>Retry <ArrowRight size={13} /></button></p>}
      {restoreRows && <div className="notice restore-watchlist">
        <span>Your watchlist is ready to restore.</span>
        <button className="button primary" disabled={loading || importing || !!stockError || (!!account && !online)}
          onClick={() => importStocks(() => restoreRows)}>Restore {restoreRows.length} stocks</button>
      </div>}
      {!restoreRows && !loading && !stockError && visible.length === 0 && <div className="notice restore-watchlist">
        <span>This browser has an empty watchlist.</span>
        <button className="button" disabled={importing || (!!account && !online)}
          onClick={() => importInput.current.click()}>Import watchlist</button>
      </div>}
      {importStatus && <p className={'notice ' + (importStatus.error ? 'error' : '')}
        role={importStatus.error ? 'alert' : 'status'}>{importStatus.message}</p>}
      <div className="horizons">
        {horizons.map(horizon => {
          const rows = visible.filter(row => row.section === horizon.id);
          const defaultOpen = isLocal && horizon.id !== 'mid' && rows.length > 0;
          return <Horizon key={horizon.id} horizon={horizon}
            rows={rows} quotes={displayQuotes} expanded={expanded[horizon.id] ?? defaultOpen}
            onToggle={() => toggle(horizon.id, defaultOpen)} onSelect={setSelection} loading={loading}
            disabled={importing || Boolean(stockError) || (!!account && !online)} />;
        })}
      </div>
      <footer>
        <p><ShieldCheck size={16} /> For tracking and education only. Not investment advice. Prices may be delayed.</p>
        {install ? <button className="button install" onClick={async () => { await install.prompt(); setInstall(null); }}>
          Install app <ArrowUpRight size={15} /></button> :
          <span><CircleHelp size={15} /> Add to Home Screen from your browser</span>}
        <input type="file" accept=".json,application/json" ref={importInput} onChange={importFile} hidden />
        <button type="button" className="footer-import"
          disabled={loading || importing || !!stockError || (!!account && !online)}
          onClick={() => importInput.current.click()}><Upload size={14} /> Import watchlist</button>
        {auth && <button type="button" className="footer-import" onClick={onAccount}
          disabled={importing || session === undefined}><LogIn size={14} />{account ? 'Sign out' : 'Sign in'}</button>}
      </footer>
    </main>
    {selection && <EditDialog selection={selection} onClose={() => setSelection(null)} onSave={save} onDelete={remove} />}
    {signIn && <SignIn onClose={() => setSignIn(false)} />}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', appBase)).catch(error => console.warn('Offline setup unavailable', error));
}
