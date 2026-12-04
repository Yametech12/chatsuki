# Chatsuki

Chatsuki is a done-for-you AI chat assistant for Philippine service
businesses: salons, clinics, dental offices, repair shops, and similar
appointment-based businesses. It answers customer inquiries, books
appointments, and captures leads 24/7. The business owner sets up
nothing technical; the assistant is built, trained, and launched for
them, and its answers stay grounded in the business's own price sheet.

Live site: https://chatsuki.vercel.app

## Pricing (canonical, mirrored in api/_businessFacts.ts)

- Pilot setup: 5,500 PHP one time. A 2,750 PHP deposit holds the
  slot; the remaining 2,750 PHP is due at the live walkthrough.
- Regular setup: 12,000 PHP one time.
- No monthly fee and no subscription. One-time payments only.

## Repository layout

- `src/` - the website and owner dashboard (React + Vite). The
  landing page, the sales and support chat widget, and the signed-in
  dashboard where owners manage their business, price sheet,
  connections, bookings, and orders.
- `api/` - Vercel serverless functions. Files starting with an
  underscore are libraries and tests, not routes.
  - `api/chat.ts` - the website chat endpoint and the shared grounded
    answering engine (also used by the Messenger pipeline).
  - `api/desk.ts` - the public per-business desk endpoint.
  - `api/pilot.ts` - the authenticated pilot confirmation write.
  - `api/messenger.ts` - the Facebook Messenger webhook. The engine
    is feature-flagged OFF (MESSENGER_ENGINE_ENABLED); the route
    answers 404 in production until it is deliberately enabled.
- `database/` - Supabase SQL migrations, numbered and applied by hand
  in the Supabase SQL Editor in order. Files in this repo are the
  record; nothing here is applied automatically.
- `public/` - static assets, including the brand cat logo.

## Develop and test

```sh
npm install
npm run dev      # local dev server
npm test         # full test suite (node test runner via tsx)
npm run lint     # tsc --noEmit
npm run build    # production build
```

## Deploy

Production is the Vercel project "chatsuki" (domain
chatsuki.vercel.app). A git push does NOT deploy on its own:
deployments are created explicitly from the main branch commit, and
a deploy is only called live after the deployment is READY, the
alias points at it, and a smoke check passes (homepage 200,
/api/messenger still 404, chat probes answering with the grounded
prices above).
