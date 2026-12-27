# Twiggy + Genie (MCP Food Ordering Agent)

Twiggy is a 6-city food delivery commerce backend, remote Streamable HTTP MCP server (`/mcp`), and **Genie** — an AI ordering assistant built with Node.js (Hono), Drizzle ORM, Supabase PostgreSQL, WebSockets, React, and Google Gemini.

## Features
- **Commerce API & Profile (M1, M2):** User auth (opaque Bearer tokens), diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergens, budget, Haversine ETA (`prep_minutes + travel_time`), closed-restaurant enforcement, and a live order lifecycle simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **Remote MCP Server (`/mcp`, M3):** Streamable HTTP endpoint exposing `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order` with Zod schemas and per-user Bearer auth.
- **Code-Level Guardrails (M5):** Diet, allergen, closed-restaurant, `> ₹2,000` high-value confirmation, cart-hashed `confirmation_id` TTL, and untrusted restaurant description sanitization enforced in server code.
- **Genie Web App (M4, G1–G3):** Streaming chat + MCP tool trace, live cart, WebSocket order tracking, gzip-compressed archived chat history, plus **Voice ordering**, **Hinglish**, **Group orders**, and **Time/Weather suggestions**.

## Setup
1. Copy `.env.example` to `.env` and set your Supabase `DATABASE_URL` and `GEMINI_API_KEY`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Push schema & seed dataset (`R001`–`R120`, `D0001`–`D3000`):
   ```bash
   npm run db:push
   npm run seed
   ```
4. Start API + Web:
   ```bash
   npm run dev:api
   npm run dev:web
   ```

## Automated Test Token (`/api/eval/token`)
Live API: `https://twiggy-api-3gdv.onrender.com` (or `http://localhost:3001` locally)

```bash
curl -X POST https://twiggy-api-3gdv.onrender.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Use the returned `token` as `Authorization: Bearer <token>` against `https://twiggy-api-3gdv.onrender.com/mcp`.

## Unit Tests (`npm test`)
```bash
npm test
```
Runs `apps/api/tests/guardrails.test.js` (diet, allergens, closed-restaurant, prompt-injection sanitization, and high-value threshold checks — 6/6 passing).

## Evals (M6)
Start the API server (`npm run dev:api`), then run:
```bash
npm run eval
```

### Observed Results (All 40 Intents from `twiggy_genie_v1/intents.json`)
| Metric | Value |
| :--- | :--- |
| Intents Run | 40 (`EVAL_LIMIT=40`) |
| Task Success | 40 / 40 (100.0%) |
| Constraint Violations | 0 |
| Avg Tool Calls | 2.70 |
| Avg Latency | 13,551 ms |
| Total Est. Cost | $0.067048 |
