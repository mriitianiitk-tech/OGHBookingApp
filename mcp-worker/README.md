# OGH / ORH Booking App — Read-Only MCP Server (Cloudflare Workers)

A lightweight, read-only **Model Context Protocol (MCP)** server hosted on Cloudflare Workers. It connects directly to your **Supabase** database and **Google Apps Script** sheet so an AI assistant can help you make allotment decisions.

## Available Read-Only Tools
1. `get_room_inventory_and_status` — Live or future point-in-time room status (`vacant`, `occupied`, `upcoming_24h`, `maintenance`).
2. `check_vacancy_for_interval` — Find all rooms completely vacant across a `checkIn` → `checkOut` interval.
3. `get_pending_requests_and_demand` — Fetch requests from your Google Sheet and compare date-wise demand against vacant capacity.
4. `get_requester_history` — Analyze repeat requesters (`officer`, `guest`, or `both`) using your merged aliases in Supabase.
5. `recommend_allotment_for_request` — Recommend the best available rooms for a request, flagging restricted/VIP rooms and capacity shortfalls.

## Deploy to Cloudflare Workers

```bash
cd mcp-worker
npm install
npx wrangler login
```

Set the required secrets:

```bash
npx wrangler secret put SUPABASE_KEY
npx wrangler secret put APPS_SCRIPT_URL
# Optional (recommended): protect your MCP endpoint with a Bearer token
npx wrangler secret put MCP_AUTH_TOKEN
```

Deploy:

```bash
npm run deploy
```

Your MCP endpoint will be:
`https://ogh-booking-mcp.<your-subdomain>.workers.dev/mcp`

Health check:
`https://ogh-booking-mcp.<your-subdomain>.workers.dev/health`
