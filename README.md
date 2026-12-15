# BITCOIN SEARCH

**Always-on Bitcoin market intelligence and explainable BUY and SELL signals.**

BITCOIN SEARCH combines keyless Bitcoin quotes from CoinMarketCap's public web data endpoint with NVIDIA Nemotron reasoning. A server-side agent monitors BTC/USD in the background, evaluates both potential entry and exit conditions at 10, 20, or 30 checks per minute, and sends confirmed BUY and SELL alerts to a real-time dashboard.

> **Important:** This application provides informational signals only. It does not predict the future, guarantee profits, or place trades. AI output can be wrong. This is not financial advice.

## Highlights

- **CoinMarketCap without an API key** — live BTC/USD quotes and cached historical charts for Bitcoin asset ID `1`.
- **Two-sided NVIDIA Nemotron analysis** — structured `BUY`, `HOLD`, `WATCH`, and `SELL` decisions with independent entry-strength and exit-risk scores, confidence, evidence factors, and invalidation criteria.
- **True background scheduling** — the Node.js agent continues running when the browser tab is closed, as long as the server process stays online.
- **Three rate-limited modes** — Low (`10 rpm`), Medium (`20 rpm`), and High (`30 rpm`) with a rolling 60-second limit and bounded concurrency.
- **Noise-resistant BUY and SELL alerts** — independent buy/sell thresholds, consecutive matching confirmations, and separate per-side cooldowns.
- **Real-time terminal UI** — Server-Sent Events, interactive charts, decision history, provider health, agent logs, and CSV exports.
- **Browser and sound notifications** — native notifications plus distinct ascending BUY and descending SELL audio tones.
- **Safe credential handling** — the NVIDIA key is never written to the public `.env`, returned by the API, or stored in browser storage.
- **Honest offline preview** — clearly labeled simulated data when CoinMarketCap is unreachable in development; demo insights never call Nemotron or trigger live alerts.

## Monitoring modes

| Mode | Target cadence | Minimum interval | Intended use |
| --- | ---: | ---: | --- |
| **Low** | 10 requests/min | 6 seconds | Efficient, continuous background coverage |
| **Medium** | 20 requests/min | 3 seconds | Faster monitoring with balanced API usage |
| **High** | 30 requests/min | 2 seconds | Maximum sampling frequency for fast-moving markets |

Each scheduled live cycle retrieves a fresh CoinMarketCap snapshot and, when a key is configured, makes one Nemotron request. A rolling-window limiter prevents scheduled AI calls from exceeding the selected requests-per-minute cap.

Higher frequency evaluates more snapshots and may notice a change sooner, but **does not guarantee a better decision**. Actual throughput can be lower when Nemotron latency exceeds the available concurrency, a provider applies a rate limit, or the agent pauses. Historical chart requests and explicit manual checks are separate.

NVIDIA developer access, complimentary credits, model availability, and rate limits depend on the current terms of your NVIDIA account. In particular, a free tier may not permit a sustained 30 requests/min. BITCOIN SEARCH honors `Retry-After`, backs off automatically, and keeps the Bitcoin price feed running during an AI cooldown.

## Quick start

### Requirements

- Node.js **20 or newer** (Node.js 22 recommended)
- npm 10+
- Outbound HTTPS access to:
  - `api.coinmarketcap.com`
  - `integrate.api.nvidia.com`
- An NVIDIA Build / AI Console API key for live Nemotron decisions

### 1. Install

```bash
npm install
```

### 2. Add your private NVIDIA key

Choose **one** of these safe options:

**Option A — application Settings (recommended for a quick start)**

1. Start the app.
2. Open **Settings → Data & AI connections**.
3. Paste your NVIDIA key and select a Nemotron model.

The key is sent only to your BITCOIN SEARCH server and held in memory. It must be entered again after a server restart.

**Option B — Git-ignored local environment**

```bash
cp .env.local.example .env.local
```

Edit `.env.local`:

```dotenv
NVIDIA_API_KEY=nvapi-your-private-key
NVIDIA_MODEL=nvidia/llama-3.3-nemotron-super-49b-v1
```

Get a developer key from [NVIDIA Build](https://build.nvidia.com/). Never put a real key in the committed `.env` file.

### 3. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The background agent starts automatically in Low mode.

### Production

```bash
npm run build
npm start
```

The production server serves the compiled React application and API from the same origin on `0.0.0.0:3000`.

## Public `.env` versus private secrets

The repository intentionally commits `.env` because the user-facing CoinMarketCap configuration is public and contains **no credentials**:

```dotenv
COINMARKETCAP_API_KEY_REQUIRED=false
NVIDIA_API_KEY=
```

| File | Committed? | Purpose |
| --- | --- | --- |
| `.env` | **Yes — public** | CoinMarketCap URLs, keyless flag, model default, monitoring defaults |
| `.env.local` | **No — Git-ignored** | Your real `NVIDIA_API_KEY` and private local overrides |
| `.env.local.example` | Yes | Safe template for `.env.local` |

`.env.local` overrides values from `.env`. Real environment variables supplied by a hosting provider also work and are not overwritten by `.env`.

## How a decision becomes an alert

```mermaid
flowchart LR
    A[Rate-limited scheduler] --> B[CoinMarketCap BTC quote]
    B --> C[Market context builder]
    C --> D[NVIDIA Nemotron]
    D --> E[Strict JSON validation]
    E --> F{BUY or SELL score ≥ its threshold?}
    F -->|No| G[Record HOLD / WATCH]
    F -->|Yes| H{Matching side confirmed consecutively?}
    H -->|No| I[Pending BUY or SELL confirmation]
    H -->|Yes| J{That side's cooldown elapsed?}
    J -->|Yes| K[BUY or SELL dashboard + browser + sound alert]
    G --> L[SSE real-time state]
    I --> L
    K --> L
```

Default alert rules:

- **Buy setup threshold:** `75 / 100`
- **Sell score threshold:** `75 / 100`
- **Confirmations:** `2` consecutive qualifying decisions on the same side
- **Cooldown:** `15` minutes per side, tracked independently for BUY and SELL
- **Profile:** `balanced` (`protective` and `patient` are also available)

Signal meanings:

- **BUY** — the entry-setup score meets its threshold and multiple bullish conditions align without unacceptable chase/range risk.
- **HOLD** — neither entry nor exit evidence provides a credible, confirmed setup.
- **WATCH** — a setup is developing, observations are insufficient, or bullish and bearish evidence conflicts.
- **SELL** — the exit-risk score meets its threshold and multiple bearish conditions support an exit.

`buyScore` and `sellScore` are independent evidence scores, not probabilities, and do not need to sum to 100. Threshold-inconsistent or conflicting model actions are normalized to `WATCH`. Both BUY and SELL alerts require consecutive confirmations; a BUY cooldown can never suppress a SELL alert, and vice versa. The app never submits an order.

## CoinMarketCap endpoint note

As requested, BITCOIN SEARCH does **not** use the key-based CoinMarketCap Developer API. It uses CoinMarketCap's unauthenticated public website endpoints:

- Quotes: `/data-api/v3/cryptocurrency/quotes/latest?id=1&convertId=2781`
- Charts: `/data-api/v3/cryptocurrency/detail/chart?id=1&range=...`

These public website endpoints have no documented uptime SLA and may change or restrict automated traffic. The client includes timeouts, response validation, short chart caching, and exponential backoff. When a quote does not include 24h High/Low, the agent derives those values from the current 24h chart and subsequent live observations. The `1H` view is sliced locally from the reliable `1D` chart plus fresh agent observations.

## Demo fallback

Development enables `DEMO_FALLBACK=true` so the interface remains reviewable in network-restricted environments. If the initial live connection fails:

- Every simulated surface is labeled **DEMO**, **SIMULATED**, or **Preview mode**.
- Prices and decisions are explicitly synthetic.
- NVIDIA is not called with simulated data.
- Simulated decisions can never create a live BUY or SELL alert.
- The agent retries CoinMarketCap every 60 seconds and replaces demo state when live data succeeds.

Set `DEMO_FALLBACK=false` to disable this behavior. The supplied Dockerfile disables it by default.

## Configuration reference

| Variable | Default | Description |
| --- | --- | --- |
| `COINMARKETCAP_API_URL` | Public CMC quotes URL | Keyless Bitcoin quote endpoint |
| `COINMARKETCAP_CHART_URL` | Public CMC chart URL | Keyless historical chart endpoint |
| `COINMARKETCAP_API_KEY_REQUIRED` | `false` | Documents that no CMC key is needed |
| `COINMARKETCAP_BITCOIN_ID` | `1` | CoinMarketCap asset ID for Bitcoin |
| `COINMARKETCAP_USD_CONVERT_ID` | `2781` | CoinMarketCap convert ID for USD |
| `NVIDIA_API_KEY` | Empty | **Secret — set only in `.env.local`, Settings, or a host secret** |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` | OpenAI-compatible NVIDIA NIM endpoint |
| `NVIDIA_MODEL` | `nvidia/llama-3.3-nemotron-super-49b-v1` | Nemotron model identifier |
| `DEFAULT_MODE` | `low` | `low`, `medium`, or `high` |
| `AUTOSTART_MONITOR` | `true` | Start background checks with the server |
| `MAX_CONCURRENT_REQUESTS` | `8` | Maximum in-flight cycles; bounded from 1 to 8 |
| `REQUEST_TIMEOUT_MS` | `35000` | Nemotron request timeout |
| `BUY_SCORE_THRESHOLD` | `75` | Entry-strength alert threshold, 50–95 |
| `SELL_SCORE_THRESHOLD` | `75` | Exit-risk alert threshold, 50–95 |
| `SIGNAL_CONFIRMATIONS_REQUIRED` | `2` | Consecutive matching-side checks, 1–5 |
| `ALERT_COOLDOWN_MINUTES` | `15` | Minimum time between alerts on each independent side |
| `RISK_PROFILE` | `balanced` | `protective`, `balanced`, or `patient` |
| `DEMO_FALLBACK` | `true` in `.env` | Clearly labeled development preview on connection failure |
| `HOST` / `PORT` | `0.0.0.0` / `3000` | HTTP bind address |

## Docker

Build and run without writing your key into an image:

```bash
docker build -t bitcoin-search .
docker run --rm -p 3000:3000 \
  -e NVIDIA_API_KEY="nvapi-your-private-key" \
  bitcoin-search
```

Or mount your ignored local file as read-only:

```bash
docker run --rm -p 3000:3000 \
  -v "$PWD/.env.local:/app/.env.local:ro" \
  bitcoin-search
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express and the Vite development middleware on port 3000 |
| `npm run build` | Type-check the frontend and create a production Vite bundle |
| `npm start` | Serve the production build and monitoring API |
| `npm test` | Run Node.js unit and agent tests |
| `npm run check` | Run TypeScript validation and all tests |

## HTTP API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness probe |
| `GET` | `/api/state` | Current public agent state (never includes the key) |
| `GET` | `/api/stream` | SSE state and confirmed alert stream |
| `POST` | `/api/agent/control` | Pause or resume with `{ "running": boolean }` |
| `PUT` | `/api/agent/mode` | Select `{ "mode": "low" \| "medium" \| "high" }` |
| `POST` | `/api/agent/analyze` | Run an immediate check |
| `POST` | `/api/feed/retry` | Retry the live CoinMarketCap connection |
| `POST` | `/api/settings/nvidia` | Store a session key/model in server memory |
| `DELETE` | `/api/settings/nvidia` | Disconnect the active runtime key |
| `PATCH` | `/api/settings` | Update BUY/SELL thresholds, confirmations, cooldown, or profile |
| `GET` | `/api/history?range=1H\|1D\|7D` | BTC/USD chart points |
| `POST` | `/api/alerts/read` | Mark all current alerts as read |

## Project structure

```text
.
├── .env                      # Public, committed keyless configuration
├── .env.local.example        # Private NVIDIA key template
├── public/                   # Static brand assets
├── server/
│   ├── agent.js              # Background scheduler, state, backoff, SSE events
│   ├── alerts.js             # Confirmation and cooldown engine
│   ├── config.js             # Public/private environment loading and modes
│   ├── demo.js               # Clearly isolated simulated preview
│   ├── index.js              # Express API, SSE, Vite/production serving
│   ├── market.js             # CoinMarketCap client and response parsers
│   ├── nvidia.js             # Nemotron prompt, request, JSON validation
│   └── tests/                # Node.js test suite
├── src/
│   ├── components/           # Terminal UI, charts, settings, modals
│   ├── hooks/                # SSE agent state and market history
│   ├── lib/                  # API client and formatters
│   ├── pages/                # Overview, Signals, History, Agent Log
│   └── types.ts              # Shared frontend contracts
├── Dockerfile
└── vite.config.ts
```

## Operational and security notes

- Agent decisions, alerts, and logs are retained in process memory (latest 60 decisions / 80 events) and reset on restart. Chart preferences and notification preferences remain in browser storage; API keys never do.
- Native browser notifications require an open, permitted browser tab. The server agent still checks in the background when the tab is closed; alerts remain available when you reopen it. Add an external notification worker if closed-browser push, email, or SMS is required.
- Keep the server running with Docker, systemd, or a process supervisor for continuous monitoring.
- This is a single-user application without built-in authentication. Before exposing it to the public internet, place it behind HTTPS and an authenticated reverse proxy so others cannot pause the agent or change its settings.
- API secrets are masked in public state and are never intentionally logged.
