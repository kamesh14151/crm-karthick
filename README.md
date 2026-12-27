# Transport desk: ERPNext's screens on Node + Express

ERPNext's own built front end (version 16), served by a Node + Express backend with a Postgres
database. No Python is needed to run it.

## What works

Sign-in, and **Vehicle** and **Driver**: list, search, filter, create, edit, delete.

**Everything else in the menus is not ported yet**, including billing, payments, accounts,
comments, attachments, printing and the email-link sign-in. Each further record type needs its
own form definition and, for invoices and payments, ERPNext's accounting rules rewritten in Node.
There is one user, `Administrator`.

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
