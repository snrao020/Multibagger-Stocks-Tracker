# Multibagger Stocks Tracker

A public read-only NSE watchlist built with React, Vite, Express, and Supabase Postgres. Visitors can browse without signing in. The administrator manages the shared list through the **Admin sign in** link in the footer.

## Database setup

Create a Supabase project and apply the SQL files in `supabase/migrations/` in order. For an existing project, apply only pending migrations. Migration 003 creates the shared watchlist and seeds the five entries. It leaves legacy private stock data in its original table. All visitors read the same rows through Express. Browser storage and previous restore files no longer affect the public watchlist.

## Run locally

Use Node.js 22 or newer:

```sh
npm ci
cp .env.example .env
```

In `.env`, set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `ADMIN_PASSWORD`. The username is `admin`. To try the requested `admin` / `admin` login on localhost, set `ADMIN_PASSWORD=admin` in the local environment. Use a strong unique password for the public service. Keep the database key, password, and quote-provider credentials on the server.

In one terminal run `npm run dev:api`. In another run `npm run dev`. Open [http://localhost:5173](http://localhost:5173). Vite proxies requests to the API on port 3001.

## Connect GitHub Pages and Render

1. Deploy this repository as a Render Blueprint or Node web service using `render.yaml`. For an existing service, set the three server variables in its Render dashboard. The Blueprint sets `FRONTEND_ORIGIN` to `https://snrao020.github.io`.
2. In GitHub under **Settings → Secrets and variables → Actions → Variables**, set `VITE_API_ORIGIN` to your Render HTTPS origin without a path. The value is a public URL. Keep server secrets out of GitHub Pages build variables.
3. Run **Deploy tracker to GitHub Pages** again. Check `/api/health` and `/api/stocks` on the Render service. The same Render service can also serve the built site directly.

When the API cannot be reached, GitHub Pages displays the bundled read-only list. Shared changes and LTP require the backend. Admin sessions expire after one hour and after server restarts. Sign-out revokes the current session.

[Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

## Market data and provider configuration

LTP means last traded price. The browser checks for quotes every 45 seconds. The API defaults to the [official NSE cash-market MCP feed](https://www.nseindia.in/nse-mcp), which NSE describes as delayed by about 1–3 minutes. The browser requests all watchlist symbols together; the server caches quotes and calls the NSE exact-symbol tool with bounded concurrency. If NSE omits a quote, the server tries delayed Yahoo Finance NSE prices and labels the resulting source. Set `QUOTE_SOURCE=yahoo` to use that fallback exclusively. The in-process quote cache lasts 45 seconds in market hours and up to four minutes when closed. The server refreshes on the next request when market status changes. Last updated reflects the provider's latest quote timestamp in IST. The status uses 09:15–15:30 IST on weekdays. Set `NSE_HOLIDAYS` to a comma-separated list of exchange closure dates in `YYYY-MM-DD` format and update it as the exchange schedule changes.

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

## API

- `GET /api/stocks` returns the public watchlist.
- `POST /api/admin/session` signs in with `username` and `password`. `DELETE /api/admin/session` signs out.
- `PUT /api/stocks/:section/:position` saves a stock. `DELETE /api/stocks/:section/:position` clears a slot. Both require the administrator's bearer token.
- `GET /api/quotes?symbols=SAILIFE,ETERNAL` returns quotes for up to 30 NSE symbols.
