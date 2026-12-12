# Notate Invest

A responsive U.S. equity research dashboard with a browser-local watchlist. It starts with AAPL, TSLA, and NVDA and accepts additional U.S. ticker symbols covered by the configured market data plan. It combines daily price history, public SEC filings, and a Qwen financial research assistant.

## Build

```sh
npm ci
npm run build
docker build -t notate-invest-api ./api
```

Next.js exports the frontend to `out/`. On the ECS instance, Nginx serves the active export from `/www/invest/current` and forwards same-origin `/api/` requests to the FastAPI container bound to `127.0.0.1:18764`. Nginx separately serves Certbot's challenge files from `/www/invest`.

## Data and model configuration

Set the following variables on the backend container using a secret store or a restricted environment file outside the web root.

| Variable | Purpose |
| --- | --- |
| `TWELVE_DATA_API_KEY` | Enables real daily bars. Without it, the dashboard shows labeled synthetic prices and metrics. |
| `DASHSCOPE_API_KEY` | Enables Qwen analysis of SEC filings. |
| `DASHSCOPE_BASE_URL` | Defaults to the Beijing compatible endpoint. Use a URL matching the key's Model Studio region. |
| `DASHSCOPE_MODEL` | Defaults to `qwen-plus`. |
| `SEC_USER_AGENT` | Identifies the application and its maintainer to SEC EDGAR. |

On ECS, the login form at `/login` uses the `invest` account. The backend reads the password hash from the separate root-only `/etc/notate-invest/login.env` file. Nginx limits login attempts. The backend keeps 12-hour sessions in memory, so a container restart requires signing in again. The market cap estimate uses the latest reported share count and closing price. The P/E uses the latest annual diluted EPS and is unavailable for non-positive earnings.

## API

- `GET /api/health` reports which integrations are configured.
- `GET /api/stock/{ticker}` returns daily closing prices, change, estimated market cap, P/E, and the 52-week high.
- `POST /api/ai/analyze` accepts `{"ticker":"AAPL","question":"Summarize the latest results"}`. A successful response includes Markdown analysis and an SEC filing link.
