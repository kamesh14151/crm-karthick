# Transport desk: ERPNext's screens on Node + Express

ERPNext's own built front end (version 16), served by a Node + Express backend with a Postgres
database. No Python is needed to run it.

## What works

Forms taken from ERPNext: **Sales Invoice, Purchase Invoice, Payment Entry, Journal Entry, Delivery Trip, Item** and
**Cost Center**, with line items. Submit and Cancel post and reverse ledger entries (INR only).

Many other menu entries open and save basic records, some with simplified forms.

**Not ported:** returns and credit notes, discounts, tax-inclusive rates, TDS, POS, stock updates,
foreign currency, e-invoicing, and financial statements. The General Ledger lists real entries
(filters are ignored); other financial reports are summaries only. The app refuses unsupported
invoice options instead of booking them wrongly.

Ledger lines for a sample invoice, payment and journal entry were compared with ERPNext 16 and matched.

## Run locally (Node 22+)

    cp .env.example .env    # fill it in
    npm install
    npm start               # http://localhost:3000/login

## Deploy to Vercel with Neon

1. Create a Neon project and copy its pooled connection string. Tables are created on first use.
2. `npx vercel link`
3. `npx vercel env add NAME production` for DATABASE_URL, APP_PASSWORD, SESSION_SECRET, COMPANY_NAME.
4. `npx vercel deploy --prod`, then open `/login`.

Not yet tried on Vercel or Neon. If the Vehicle list stays empty there, check that the `QUERY`
requests the screens send are reaching the function.

## Licence

The front end and form definitions come from ERPNext (GPL v3, see LICENSE) and Frappe (MIT).
If you give this app to others, GPL terms apply.
