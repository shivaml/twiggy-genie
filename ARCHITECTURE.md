# Architecture — Twiggy + Genie + MCP

## System Overview
```
React Web App (apps/web)
  ├── HTTP / SSE ──► Genie Agent (apps/api/src/agent/genie.js) ◄──► Google Gemini
  │                      └──► Real MCP Client ──► /mcp (apps/api/src/mcp/server.js)
  ├── REST API   ──► Auth, Commerce, Gzip Chats, Group Orders
  └── WebSocket  ──► ws://.../ws (Order Simulator + Group Cart Sync)
                                                        │
External MCP Clients (Claude / Cursor / Grader) ────────┴──► Supabase PostgreSQL (Drizzle)
```

## Key Design Decisions

### 1. Why `confirmation_id` Lives in Code
An LLM can hallucinate user confirmation, be tricked by prompt injections inside restaurant descriptions, or call `place_order` after modifying the cart.
- `preview_order` hashes the exact cart (`cartHash`), stores a 5-minute TTL `order_previews` row in PostgreSQL, and returns its UUID as `confirmation_id`.
- `place_order` verifies in a DB transaction that the `confirmation_id` exists, belongs to the authenticated user, is unused, is unexpired, and matches `cartHash`.

### 2. How Genie Decides to Ask vs. Act
- Uses profile defaults (`city`, `diet`, `allergens`, `budget`) without asking.
- Acts immediately when constraints are clear (e.g., *"spicy veg under 300"*).
- Asks at most **one** clarifying question when a request is genuinely ambiguous.
- Always calls `preview_order` and waits for explicit confirmation (`"yes"` / `"confirm"`) before `place_order`.

### 3. Guardrails in Code (Not Just Prompts)
Because external MCP clients and automated tests connect directly to `/mcp`, all safety checks (`validateDishForUser`, closed-restaurant blocking, `> ₹2,000` `high_value_confirmed` flag, and `sanitizeUntrustedText`) run inside `apps/api/src/mcp/tools.js` and `apps/api/src/lib/guardrails.js`.

### 4. Gzip-Compressed Chat History
Active chats are stored in `messages` for fast appends; when archived/closed (`POST /api/chats/:id/compress`), messages are serialized, compressed with `zlib.gzipSync` into `conversations.compressed_blob` (`BYTEA`), and deleted from `messages`, while `conversations.title` remains uncompressed for fast sidebar loading.
