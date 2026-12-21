# Chatsuki Agent API

The Agent API lets a Chatsuki client's own AI agent work with that
client's Chatsuki data: availability, bookings, orders, and leads.
Every key belongs to exactly one business, and the API only ever
returns that business's data. The same key also unlocks the MCP
connector, so an AI tool that speaks the Model Context Protocol can
call the same five operations as tools.

Base URL: `https://chatsuki.vercel.app`

All requests are JSON. All endpoints require the key. There is no
public, keyless surface: a request with a missing, unknown, or
revoked key gets `401 { "error": "unauthorized" }` on every path.

## Getting a key

Keys are self-serve. The signed-in owner creates and revokes keys for
their own business in the dashboard's AI Agent Access panel (migration
`database/022_agent_api_keys_owner_policies.sql` scopes the key table
to the owning business). The key is generated in the browser by a
cryptographically secure random generator (a CSPRNG), at 32 or more
random characters, with the `ck_` prefix. A key is never chosen by
hand, typed from memory, or derived from a word, name, or pattern.

Chatsuki stores only the key's SHA-256 hash. The dashboard shows the
raw key once, at creation, and never again. The raw key is never
stored anywhere in Chatsuki, so a lost key cannot be recovered; the
owner revokes it and creates a new one.

Owner steps:

1. Sign in to the Chatsuki dashboard with the business that owns the
   data.
2. Open the AI Agent Access tab.
3. Enter an optional label (for example the client agent name) and
   select Create key.
4. Copy the raw key from the one-time field and keep it somewhere
   safe. It is shown only once.

## Revoking a key

Revoking takes effect on the next request. The key row and its audit
history stay in place; only access ends.

In the dashboard's AI Agent Access tab, find the key and select
Revoke, then Confirm revoke.

To issue a replacement, create a new key in the same panel with a
fresh raw key.

Operators can still audit or revoke keys directly in the Supabase SQL
Editor (after migration `database/021_agent_api_keys.sql` has been
applied):

```sql
update public.agent_api_keys
   set revoked_at = now()
 where id = '<the key row id>';
```

## Authentication

Send the key on every request:

```
Authorization: Bearer <your raw key>
```

Each key is limited to 60 requests per minute. Past the limit the
API answers `429 { "error": "rate_limited" }`. Every authenticated
call is recorded in an audit log (key, endpoint, method, status)
that the operator can review.

## Endpoints

### GET /api/agent/availability

The business's opening hours and timezone, plus its upcoming booked
times (pending and confirmed bookings with a scheduled time).
Chatsuki bookings are requests the business confirms, so there is
no fixed slot grid: use the booked times to avoid asking for a time
that is already taken.

```bash
curl -s https://chatsuki.vercel.app/api/agent/availability \
  -H "Authorization: Bearer <your raw key>"
```

### GET /api/agent/bookings

The business's most recent bookings. Optional query parameter
`limit`: an integer from 1 to 200, default 50.

```bash
curl -s "https://chatsuki.vercel.app/api/agent/bookings?limit=50" \
  -H "Authorization: Bearer <your raw key>"
```

### POST /api/agent/bookings

Create a booking request for the key's business. The booking lands
as `pending`; the business confirms the time. The business is taken
from the key, never from the request: a body that names a different
`business_id` is rejected with `400 { "error": "business_mismatch" }`.

Fields: `name` (required), `contact` (required), `service`
(required), `preferred` (required, the customer's preferred schedule
in words, or a date and time such as `2026-12-25 18:30`),
`partySize` (optional, integer 1 to 200), `notes` (optional).

```bash
curl -s -X POST https://chatsuki.vercel.app/api/agent/bookings \
  -H "Authorization: Bearer <your raw key>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Ana Santos",
    "contact": "0917 000 0000",
    "service": "Haircut",
    "preferred": "2026-12-25 18:30",
    "partySize": 2
  }'
```

Success: `201 { "ok": true, "booking_id": "<id>", "status": "pending" }`.

### GET /api/agent/orders

The business's most recent orders (orders linked to the business).
Same `limit` parameter as bookings.

```bash
curl -s "https://chatsuki.vercel.app/api/agent/orders?limit=50" \
  -H "Authorization: Bearer <your raw key>"
```

### GET /api/agent/leads

The most recent leads linked to the business. Same `limit`
parameter as bookings. Leads collected by the Chatsuki site widget
belong to Chatsuki itself and are never returned here; only leads
linked to the key's business are.

```bash
curl -s "https://chatsuki.vercel.app/api/agent/leads?limit=50" \
  -H "Authorization: Bearer <your raw key>"
```

## Errors

| Status | Body | Meaning |
| --- | --- | --- |
| 400 | `{ "error": "invalid_booking", "field": "<field>" }` | A booking field failed validation; the field names the problem. |
| 400 | `{ "error": "business_mismatch" }` | The booking body named a different business than the key's. |
| 400 | `{ "error": "invalid_request", "field": "limit" }` | The limit parameter was not an integer from 1 to 200. |
| 400 | `{ "error": "payload_too_large" }` | The request body was too large. |
| 401 | `{ "error": "unauthorized" }` | Missing, unknown, or revoked key. |
| 404 | `{ "error": "not_found" }` | No such path under /api/agent. |
| 405 | `{ "error": "method_not_allowed" }` | The path exists but not for that method. |
| 429 | `{ "error": "rate_limited" }` | Over 60 requests in a minute for this key. |
| 502 | `{ "error": "upstream_unavailable" }` | The data store did not answer; retry later. |

## MCP connector

The same key unlocks an MCP server (streamable HTTP, JSON-RPC) at
`/api/agent/mcp`, with five tools that wrap the endpoints above:
`get_availability`, `list_bookings`, `create_booking`,
`list_orders`, and `list_leads`. A client whose AI tool supports
remote MCP servers with a custom Authorization header can connect
with a configuration like:

```json
{
  "mcpServers": {
    "chatsuki": {
      "url": "https://chatsuki.vercel.app/api/agent/mcp",
      "headers": {
        "Authorization": "Bearer <your raw key>"
      }
    }
  }
}
```

Without the key the MCP endpoint answers 401 like every other path;
there is no way to list or call tools without one.

## Notes

- The API activates per deployment once migration 021 has been
  applied to the database. Before that, every key check fails
  closed with a 401, because there is no key table to check
  against.
- Whether the Agent API is part of a setup package or a separate
  add-on is a Chatsuki business decision; this document makes no
  pricing promise either way.
