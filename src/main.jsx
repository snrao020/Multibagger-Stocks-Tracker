import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, CandlestickChart,
  ChevronDown, CircleHelp, Layers3, LogIn, Plus, Pencil,
  ShieldCheck, Target, X, Zap,
} from 'lucide-react';
import { companies, horizons } from './data';
import { cleanStock, planImport, slots } from '../shared/watchlist';
import publicWatchlist from './public-watchlist.json';
import './style.css';

const appBase = new URL(import.meta.env.BASE_URL, location.origin);
const apiOrigin = (import.meta.env.VITE_API_ORIGIN || '').replace(/\/$/, '');
const apiEnabled = import.meta.env.VITE_STATIC_HOST !== 'true' || Boolean(apiOrigin);
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const tableColumns = [
  ['Stock Name', 'Stock'], ['LTP', 'LTP'], ['Entry Price', 'Entry'],
  ['Target', 'Target'], ['Stop Loss', 'Stop Loss'],
];
const iconByHorizon = { long: Layers3, mid: Target, short: Zap };
const initialStocks = planImport(publicWatchlist, []).added;
const entryNumber = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

function SignIn({ onClose, onSignIn }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const { username, password } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const session = await api('/admin/session', null, {
        method: 'POST', body: JSON.stringify({ username, password }),
      });
      onSignIn(session);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title="Admin sign in" onClose={onClose} busy={busy}>
    {apiEnabled ? <form onSubmit={submit}>
      <label>Username<input required name="username" autoComplete="username" /></label>
      <label>Password<input required name="password" type="password" autoComplete="current-password" /></label>
      <button className="button primary full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      {error && <p role="alert" className="notice error">{error}</p>}
    </form> : <p className="notice">Admin sign-in becomes available when the quote and storage server is connected.</p>}
  </Dialog>;
}

function Horizon({ horizon, rows, quotes, expanded, onToggle, onSelect, canEdit, disabled }) {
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
            <tbody>{(canEdit ? slots : rows.map(row => row.row_position).sort((a, b) => a - b)).map(position => {
              const row = rows.find(item => item.row_position === position);
              const quote = row && quotes[row.symbol];
              const price = quote?.price;
              const state = price >= Number(row?.target) ? 'hit-target' : row?.stop_loss != null && price <= Number(row.stop_loss) ? 'hit-stop' : '';
              return <tr key={position} className={row ? state : 'empty-row'}>
                <th scope="row">{canEdit ? <button className={'row-button ' + (row ? 'filled' : '')} disabled={disabled}
                  onClick={() => onSelect({ horizon, position, row })}
                  aria-label={row ? 'Edit ' + row.symbol : 'Add stock in slot ' + position}>
                  {row ? <>
                    <span className="ticker-icon"><CandlestickChart size={16} /></span>
                    <span className="ticker-label"><strong>{row.symbol}</strong><small>{companies[row.symbol] || 'NSE equity'}</small></span>
                    <Pencil className="row-pencil" size={14} />
                  </> : <><span className="slot-icon"><Plus size={16} /></span><span>Add stock</span></>}
                </button> : <div className="row-button filled">
                  <span className="ticker-icon"><CandlestickChart size={16} /></span>
                  <span className="ticker-label"><strong>{row.symbol}</strong><small>{companies[row.symbol] || 'NSE equity'}</small></span>
                </div>}</th>
                <td>{price ? <><PriceAmount value={price} /><Percent value={change(price, quote.previousClose)} arrows />
                  {quote.stale && <small className="muted">Cached</small>}</> : <span className="dash">—</span>}</td>
                <td>{row ? <>
                  <span className="entry-range">{row.entry_note?.replace(/;\s*add level\b.*$/i, '').replaceAll('₹', '') || entryNumber.format(row.entry_price)}</span>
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
            })}
            {!canEdit && !rows.length && <tr><td colSpan={5} className="empty-section">No stocks in this section.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>;
}

function App() {
  const [session, setSession] = useState(null);
  const [stocks, setStocks] = useState(initialStocks);
  const [sharedLoaded, setSharedLoaded] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [selection, setSelection] = useState(null);
  const [signIn, setSignIn] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [stockError, setStockError] = useState('');
  const [quotes, setQuotes] = useState(null);
  const [quoteError, setQuoteError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [install, setInstall] = useState(null);
  const token = session?.token;
  const canEdit = Boolean(token);
  const visible = stocks;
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
    if (!session) return;
    const expiry = setTimeout(() => {
      setSession(null);
      setSelection(null);
    }, Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(expiry);
  }, [session]);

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
    if (!apiEnabled || !online) return;
    const controller = new AbortController();
    api('/stocks', null, { signal: controller.signal })
      .then(rows => {
        if (!controller.signal.aborted) {
          setStocks(rows);
          setSharedLoaded(true);
          setStockError('');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setStockError('Shared watchlist unavailable. Showing the last available list.');
      });
    return () => controller.abort();
  }, [online, revision]);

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
  async function save(row) {
    const saved = await api('/stocks/' + row.section + '/' + row.row_position, token, {
      method: 'PUT', body: JSON.stringify(row),
    });
    setStocks(current => [...current.filter(item =>
      item.section !== row.section || item.row_position !== row.row_position), saved]);
    setSelection(null);
  }

  async function remove(section, position) {
    await api('/stocks/' + section + '/' + position, token, { method: 'DELETE' });
    setStocks(current => current.filter(item => item.section !== section || item.row_position !== position));
    setSelection(null);
  }

  function onAccount() {
    if (!token) { setSignIn(true); return; }
    setSession(null);
    setSelection(null);
    api('/admin/session', token, { method: 'DELETE' }).catch(() => {});
  }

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
          {canEdit && <p>Admin mode</p>}
        </div>
        <div className="tracked-count">
          <span>Tracked stocks</span>
          <strong>{visible.length}<small> / 30</small></strong>
        </div>
      </section>
      <div className="feed-status" role="status"><span><i className={open && online && !quoteError ? 'live-dot' : ''} />{label} · {dataLabel}</span>
        <span className="feed-currency">Prices in INR</span></div>
      {stockError && <p className="notice error" role="alert">{stockError} <button onClick={() => setRevision(value => value + 1)}>Retry <ArrowRight size={13} /></button></p>}
      <div className="horizons">
        {horizons.map(horizon => {
          const rows = visible.filter(row => row.section === horizon.id);
          const defaultOpen = horizon.id !== 'mid' && rows.length > 0;
          return <Horizon key={horizon.id} horizon={horizon}
            rows={rows} quotes={displayQuotes} expanded={expanded[horizon.id] ?? defaultOpen}
            onToggle={() => toggle(horizon.id, defaultOpen)} onSelect={setSelection} canEdit={canEdit}
            disabled={!sharedLoaded || Boolean(stockError) || !online} />;
        })}
      </div>
      <footer>
        <p><ShieldCheck size={16} /> For tracking and education only. Not investment advice. Prices may be delayed.</p>
        {install ? <button className="button install" onClick={async () => { await install.prompt(); setInstall(null); }}>
          Install app <ArrowUpRight size={15} /></button> :
          <span><CircleHelp size={15} /> Add to Home Screen from your browser</span>}
        <button type="button" className="footer-import" onClick={onAccount}>
          <LogIn size={14} />{canEdit ? 'Admin sign out' : 'Admin sign in'}
        </button>
      </footer>
    </main>
    {canEdit && selection && <EditDialog selection={selection} onClose={() => setSelection(null)} onSave={save} onDelete={remove} />}
    {signIn && <SignIn onClose={() => setSignIn(false)} onSignIn={next => { setSession(next); setSignIn(false); }} />}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', appBase)).catch(error => console.warn('Offline setup unavailable', error));
}
