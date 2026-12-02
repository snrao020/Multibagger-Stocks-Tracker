import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import {
  Activity, ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, BarChart3, CandlestickChart,
  ChevronDown, CircleHelp, Clock3, Layers3, LockKeyhole, LogIn, Plus, Pencil,
  Radio, RefreshCw, ShieldCheck, Target, TrendingUp, Upload, X, Zap,
} from 'lucide-react';
import { companies, horizons, removeLegacySamples } from './data';
import { cleanStock, planImport, slots } from '../shared/watchlist';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const appBase = new URL(import.meta.env.BASE_URL, location.origin);
const apiOrigin = (import.meta.env.VITE_API_ORIGIN || '').replace(/\/$/, '');
const apiEnabled = import.meta.env.VITE_STATIC_HOST !== 'true' || Boolean(apiOrigin);
const auth = apiEnabled && url && key ? createClient(url, key) : null;
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const timestamp = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});
const tableColumns = [
  ['Stock Name', 'Stock'], ['LTP', 'LTP'], ['Entry Price', 'Entry'],
  ['Target', 'Target'], ['Stop Loss', 'Stop Loss'],
];
const iconByHorizon = { long: Layers3, mid: Target, short: Zap };
const localKey = 'multibagger:watchlist';
const legacyLocalKey = 'multibagger:demo';
const openKey = 'multibagger:expanded:v2';

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function write(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch { /* Storage may be unavailable in private browsing. */ }
}
function readLocalStocks() {
  return read(localKey, removeLegacySamples(read(legacyLocalKey, [])));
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
                <td>{row ? <><PriceAmount value={row.entry_price} /><Percent value={change(price, row.entry_price)} />{row.entry_note && <small className="muted level-note">{row.entry_note}</small>}</> : <span className="dash">—</span>}</td>
                <td>{row ? <><PriceAmount value={row.target} /><Percent value={change(Number(row.target), row.entry_price)} />{Boolean(row.extra_targets?.length) && <small className="muted level-note">{row.extra_targets.map(amount => rupees.format(amount)).join(' · ')}</small>}</> : <span className="dash">—</span>}</td>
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
  const [expanded, setExpanded] = useState(() => read(openKey, {}));
  const [selection, setSelection] = useState(null);
  const [signIn, setSignIn] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [loadingRows, setLoading] = useState(Boolean(auth));
  const [stockError, setStockError] = useState('');
  const [quotes, setQuotes] = useState(null);
  const [quoteError, setQuoteError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);
  const [quoteRevision, setQuoteRevision] = useState(0);
  const [install, setInstall] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState(null);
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
      setStocks(readLocalStocks());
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
    if (!apiEnabled || !online) { setRefreshing(false); return; }
    let timer;
    const controller = new AbortController();
    async function update() {
      setRefreshing(true);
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
          setRefreshing(false);
          timer = setTimeout(update, delay);
        }
      }
    }
    update();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [symbolString, online, quoteRevision]);

  function toggle(id) {
    const next = { ...expanded, [id]: expanded[id] !== true };
    setExpanded(next);
    write(openKey, next);
  }
  function firstEmpty() {
    for (const horizon of horizons) {
      const position = slots.find(slot => !stocks.some(row => row.section === horizon.id && row.row_position === slot));
      if (position) {
        if (expanded[horizon.id] !== true) toggle(horizon.id);
        setSelection({ horizon, position });
        return;
      }
    }
  }
  async function importStocks(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImporting(true);
    setImportStatus(null);
    try {
      if (file.size > 24_000) throw new Error('Choose a watchlist JSON file under 24 KB.');
      let rows;
      try { rows = JSON.parse(await file.text()); }
      catch { throw new Error('Choose a valid watchlist JSON file.'); }
      const result = account ? await api('/stocks/import', token, {
        method: 'POST', body: JSON.stringify(rows),
      }) : planImport(rows, stocks);
      const next = [...stocks, ...result.added];
      if (!account) localStorage.setItem(localKey, JSON.stringify(next));
      setStocks(next);
      setImportStatus({ message: 'Imported ' + result.added.length + ' stocks. Skipped ' + result.skipped + ' already on your watchlist.' });
    } catch (error) { setImportStatus({ message: error.message, error: true }); }
    finally { setImporting(false); }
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
    <header className="topbar">
      <div className="shell top-inner">
        <a className="identity" href={appBase.href} aria-label="Multibagger Stocks Tracker home">
          <span className="brand-mark"><TrendingUp size={24} /></span>
          <span className="brand-copy"><strong><span>Multibagger</span> Stocks Tracker</strong><small>Trade together, achieve together</small></span>
        </a>
        <div className="header-actions">
          <span className="market-pill"><i className={open && online ? 'live-dot' : ''} />{label}</span>
          <button className="button account" onClick={onAccount} disabled={importing || (Boolean(auth) && session === undefined)}>
            <LogIn size={16} />{account ? 'Sign out' : 'Sign in'}
          </button>
        </div>
      </div>
    </header>
    <main className="shell main">
      <section className="hero">
        <div className="hero-art" aria-hidden="true" />
        <div className="hero-content">
          <div className="hero-label"><Activity size={15} /> NSE WATCHLIST</div>
          <h1><span>Multibagger</span><br />Stocks Tracker</h1>
          <p>Trade together, achieve together</p>
        </div>
        <div className="exchange"><BarChart3 size={14} /> NSE <span>·</span> INR</div>
      </section>

      <div className="summary" aria-label="Watchlist overview">
        <div className="metric"><span className="metric-icon violet"><BarChart3 size={19} /></span>
          <div><span>Tracked stocks</span><strong>{loading ? '—' : visible.length}<small> / 30</small></strong></div>
        </div>
        <div className="metric"><span className="metric-icon amber"><Clock3 size={19} /></span>
          <div><span>Market status</span><strong className="metric-text">{label}</strong></div>
        </div>
        <div className="metric metric-update"><span className="metric-icon blue"><Radio size={19} /></span>
          <div><span>Last updated</span><strong className="metric-text">{latest ? timestamp.format(new Date(latest)) + ' IST' : '—'}</strong></div>
        </div>
      </div>

      <div className="watch-heading">
        <div><h2>My Watchlist</h2><p><LockKeyhole size={13} /> {isLocal ? 'Saved on this device' : 'Private watchlist'}</p></div>
        <div className="watch-actions">
          <input type="file" accept=".json,application/json" ref={importInput} onChange={importStocks} hidden />
          <button className="icon-button" aria-label="Import watchlist" title="Import watchlist"
            disabled={loading || importing || !!stockError || (!!account && !online)}
            onClick={() => importInput.current.click()}><Upload size={17} /></button>
          <button className="icon-button refresh" title="Refresh quotes" aria-label="Refresh quotes" disabled={!apiEnabled || !online || refreshing}
            onClick={() => setQuoteRevision(value => value + 1)}><RefreshCw size={17} className={refreshing ? 'spin' : ''} /></button>
          <button className="button primary" disabled={loading || importing || !!stockError || visible.length === 30 || (!!account && !online)}
            onClick={firstEmpty}><Plus size={19} /> Add stock</button>
        </div>
      </div>
      <div className="feed-status" role="status"><span><i className={open && online && !quoteError ? 'live-dot' : ''} />{dataLabel}</span>
        <span className="feed-currency">Prices in INR</span></div>
      {stockError && <p className="notice error" role="alert">{stockError} <button onClick={() => setRevision(value => value + 1)}>Retry <ArrowRight size={13} /></button></p>}
      {importStatus && <p className={'notice ' + (importStatus.error ? 'error' : '')} role={importStatus.error ? 'alert' : 'status'}>{importStatus.message}</p>}
      <div className="horizons">
        {horizons.map(horizon => <Horizon key={horizon.id} horizon={horizon}
          rows={visible.filter(row => row.section === horizon.id)} quotes={displayQuotes} expanded={expanded[horizon.id] === true}
          onToggle={() => toggle(horizon.id)} onSelect={setSelection} loading={loading}
          disabled={importing || Boolean(stockError) || (!!account && !online)} />)}
      </div>
      <footer>
        <p><ShieldCheck size={16} /> For tracking and education only. Not investment advice. Prices may be delayed.</p>
        {install ? <button className="button install" onClick={async () => { await install.prompt(); setInstall(null); }}>
          Install app <ArrowUpRight size={15} /></button> :
          <span><CircleHelp size={15} /> Add to Home Screen from your browser</span>}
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
