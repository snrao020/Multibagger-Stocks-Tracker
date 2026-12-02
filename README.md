# Multibagger Stocks Tracker

**Trade together, achieve together**

A private NSE watchlist, built with React, Vite, Tailwind CSS, Express, and Supabase Postgres. Each account has ten slots in each of the Long Term, Mid Term, and Short Term sections. Email magic links and Google are supported.

## Run locally

Requires Node.js 22 or newer with npm.

```sh
npm ci
cp .env.example .env
```

For account sign-in and cloud storage:

1. Create a Supabase project. Run migrations [001](supabase/migrations/001_watchlists.sql) and [002](supabase/migrations/002_watchlist_levels.sql) in order in its SQL Editor, or apply them with the Supabase CLI. On an existing database, apply only migrations that are still pending.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env` from the project's Connect dialog. A legacy anon key also works. Use the publishable key for this app. Supabase Auth owns the user records and Postgres row-level security restricts stock rows to their owner.
3. Enable Email in Supabase Auth. The default email template uses a magic link. Configure custom SMTP for production delivery. In Authentication → URL Configuration, allow `http://localhost:5173/` for local redirects.
4. Enable Google in Supabase Auth and enter the Google OAuth client ID and secret in the Supabase dashboard. In Google Cloud, add the Supabase callback shown in the provider setup to the OAuth client's authorized redirect URIs.

[Supabase Google setup](https://supabase.com/docs/guides/auth/social-login/auth-google) · [Redirect URL setup](https://supabase.com/docs/guides/auth/redirect-urls) · [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

Run the API and frontend in separate terminals:

```sh
npm run dev:api
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies the API to port 3001. If you change the local API port, update the proxy in `vite.config.js`. The signed-out watchlist keeps edits in that browser and tries to load delayed quotes from the API. Signed-in accounts start with an empty database-backed watchlist.

To test the production build and home-screen installation locally:

```sh
npm run build
npm start
```

Open [http://localhost:3001](http://localhost:3001). The service worker caches the application shell. Account reads and writes require connectivity. An open watchlist retains the latest available prices in memory when the connection drops. On Android, install from the browser prompt or menu. On iPhone, use Safari’s Share menu and choose Add to Home Screen. Outside localhost, use HTTPS.

## Deploy the frontend on GitHub Pages

1. Copy the contents of this source directory to the repository root. Include the hidden `.github/workflows/deploy-pages.yml` file and keep `package.json` at the root.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Commit to the default branch, or open **Actions → Deploy tracker to GitHub Pages → Run workflow**. When it succeeds, open the URL under **Settings → Pages**.

The workflow builds and publishes `dist`, using the correct URL prefix for your repository. Without a backend, this deployment keeps edits on the current browser. Quotes require a backend connection.

For delayed NSE quotes, account sign-in, and database sync on Pages:

1. Deploy the Express API on Render using the steps below. On Render, set `FRONTEND_ORIGIN` to your Pages origin, for example `https://snrao020.github.io` (without the repository path or trailing slash). This permits browser API requests from that origin. Stock access remains scoped to the authenticated account.
2. In GitHub, add `VITE_API_ORIGIN` as a repository Actions variable with your Render origin, for example `https://your-tracker.onrender.com`. For optional account features, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as Actions variables from the same Supabase project used by Render. Keep provider tokens on Render.
3. Add the complete Pages URL, including the repository path and trailing slash, to Supabase's redirect allowlist. Run the Pages workflow again after updating the variables.

[GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Vite static deployment](https://vite.dev/guide/static-deploy)

## Deploy on Render

1. Push this directory to a Git repository with `package.json` at the service root.
2. Create a Render Blueprint from the included `render.yaml`, or create a Node web service with build command `npm ci --include=dev && npm run build` and start command `npm start`. Render supplies `PORT`. The health endpoint is `/api/health`.
3. Set both Supabase environment variables before the build. Add the Render HTTPS origin, with a trailing slash, to the Supabase redirect allowlist and set it as the production Site URL. Rebuild after changing any Vite environment variable.

[Render Express deployment](https://render.com/docs/deploy-node-express-app) · [Blueprint reference](https://render.com/docs/blueprint-spec)

## Market data and provider configuration

LTP means last traded price. The browser checks for quotes every 45 seconds. The API defaults to the [official NSE cash-market MCP feed](https://www.nseindia.in/nse-mcp), which NSE describes as delayed by about 1–3 minutes. The browser requests all watchlist symbols together; the server caches quotes and calls the NSE exact-symbol tool with bounded concurrency. Set `QUOTE_SOURCE=yahoo` to use Yahoo Finance Spark as a delayed fallback. The in-process quote cache lasts 45 seconds in market hours and up to four minutes when closed. The server refreshes on the next request when market status changes. Last updated reflects the provider's latest quote timestamp in IST. The status uses 09:15–15:30 IST on weekdays. Set `NSE_HOLIDAYS` to a comma-separated list of exchange closure dates in `YYYY-MM-DD` format and update it as the exchange schedule changes.

If the feed fails, the app labels cached quotes when available. The default NSE feed is intended for informational and educational use. Verify display permissions before wider distribution. The market-close display shows the latest available regular-session price from the provider.

To switch feeds, implement a batch adapter in `server/priceService.js`, or set `QUOTE_PROVIDER_URL` and optionally `QUOTE_PROVIDER_TOKEN` for a server-side gateway. The gateway receives `GET ?symbols=RELIANCE,TCS` and should return the normalized shape below. Send the last completed regular-session price after close, and use the prior session's close as the reference for day change. For Zerodha, Angel One, or Upstox, keep provider sign-in, instrument-token mapping, and credential rotation inside your adapter or gateway.

```json
{
  "quotes": [
    {
      "symbol": "RELIANCE",
      "price": 1383.4,
      "previousClose": 1382.6,
      "updatedAt": "2026-02-20T09:58:00Z"
    }
  ]
}
```

## Import a watchlist

Use **Import watchlist** at the bottom of the page and select a watchlist JSON file. Keep files containing your stock levels outside your public repository. When signed out, imports are stored in the current browser. When signed in, imports are stored in your Supabase account. Import fills open slots in each section, skips symbols already present in the same section, and preserves existing entries.

Each entry includes the normal PUT fields plus `section`, with optional `entry_note` and `extra_targets`. A missing stop loss may be entered as `null`. For a buy range, the numeric entry is a calculation reference and the range is recorded in the buy note.

## REST API

- `GET /api/stocks` lists the signed-in user's stock slots.
- `POST /api/stocks/import` adds a JSON array of stocks to free slots.
- `PUT /api/stocks/:section/:position` creates or updates a slot.
- `DELETE /api/stocks/:section/:position` clears a slot.
- `GET /api/quotes?symbols=RELIANCE,TCS` returns up to 30 delayed quotes.
- `GET /api/symbols?q=RELIANCE` returns NSE symbol suggestions.

Stock CRUD uses a Supabase access token in the `Authorization: Bearer …` header. Sections are `long`, `mid`, and `short`. Positions are 1–10. The PUT body takes `symbol`, `entry_price`, `target`, `stop_loss`, and `time_frame`. Price values are positive, with up to two decimals. The first target must exceed the entry price and any stop loss must be below it. Optional `extra_targets` must be in ascending order above the first target.

Hero photo by Rafael Minguet Delgado. [Pexels](https://www.pexels.com/photo/stock-market-trading-chart-with-candlestick-pattern-38821173/)
