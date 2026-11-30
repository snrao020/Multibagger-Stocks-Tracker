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

1. Create a Supabase project. Run [the migration](supabase/migrations/001_watchlists.sql) once in its SQL Editor, or apply the migration with the Supabase CLI.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env` from the project's Connect dialog. A legacy anon key also works. Use the publishable key for this app. Supabase Auth owns the user records and Postgres row-level security restricts stock rows to their owner.
3. Enable Email in Supabase Auth. The default email template uses a magic link. Configure custom SMTP for production delivery. In Authentication → URL Configuration, allow `http://localhost:5173/` for local redirects.
4. Enable Google in Supabase Auth and enter the Google OAuth client ID and secret in the Supabase dashboard. In Google Cloud, add the Supabase callback shown in the provider setup to the OAuth client's authorized redirect URIs.

[Supabase Google setup](https://supabase.com/docs/guides/auth/social-login/auth-google) · [Redirect URL setup](https://supabase.com/docs/guides/auth/redirect-urls) · [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

Run the API and frontend in separate terminals:

```sh
npm run dev:api
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies the API to port 3001. If you change the local API port, update the proxy in `vite.config.js`. The signed-out demo starts with sample stocks, keeps edits on that browser, and tries to load delayed quotes from the API. Signed-in accounts start with an empty database-backed watchlist.

To test the production build and home-screen installation locally:

```sh
npm run build
npm start
```

Open [http://localhost:3001](http://localhost:3001). The service worker caches the application shell. Account reads and writes require connectivity. An open watchlist retains the latest available prices in memory when the connection drops. On Android, install from the browser prompt or menu. On iPhone, use Safari’s Share menu and choose Add to Home Screen. Outside localhost, use HTTPS.

## Deploy on Render

1. Push this directory to a Git repository with `package.json` at the service root.
2. Create a Render Blueprint from the included `render.yaml`, or create a Node web service with build command `npm ci --include=dev && npm run build` and start command `npm start`. Render supplies `PORT`. The health endpoint is `/api/health`.
3. Set both Supabase environment variables before the build. Add the Render HTTPS origin, with a trailing slash, to the Supabase redirect allowlist and set it as the production Site URL. Rebuild after changing any Vite environment variable.

[Render Express deployment](https://render.com/docs/deploy-node-express-app) · [Blueprint reference](https://render.com/docs/blueprint-spec)

## Market data and provider configuration

The browser checks for quotes every 45 seconds. The API uses a single Yahoo Finance Spark request for uncached NSE symbols, with the `.NS` suffix. The in-process quote cache lasts 45 seconds in market hours and up to four minutes when closed. The server refreshes on the next request when market status changes. Last updated reflects the provider's latest quote timestamp in IST. The status uses 09:15–15:30 IST on weekdays. Set `NSE_HOLIDAYS` to a comma-separated list of exchange closure dates in `YYYY-MM-DD` format and update it as the exchange schedule changes.

Yahoo is a best-effort delayed source. If it fails, the app labels cached quotes when available. Signed-out demo sample prices are labeled separately. The market-close display shows the latest available regular-session price from the provider.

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

## REST API

- `GET /api/stocks` lists the signed-in user's stock slots.
- `PUT /api/stocks/:section/:position` creates or updates a slot.
- `DELETE /api/stocks/:section/:position` clears a slot.
- `GET /api/quotes?symbols=RELIANCE,TCS` returns up to 30 delayed quotes.
- `GET /api/symbols?q=RELIANCE` returns NSE symbol suggestions.

Stock CRUD uses a Supabase access token in the `Authorization: Bearer …` header. Sections are `long`, `mid`, and `short`. Positions are 1–10. The PUT body takes `symbol`, `entry_price`, `target`, `stop_loss`, and `time_frame`. Price values are positive, with up to two decimals, and must satisfy Stop Loss < Entry Price < Target.

Hero photo by Rafael Minguet Delgado. [Pexels](https://www.pexels.com/photo/stock-market-trading-chart-with-candlestick-pattern-38821173/)
