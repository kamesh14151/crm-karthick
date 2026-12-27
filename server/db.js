import pg from 'pg';

export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 5000 });
db.on('error', (err) => console.error(err));

let ready;
export const init = () => {
  // Several copies may start at once. The lock makes them create tables one at a time;
  // statements sent together run as one transaction, which releases it.
  ready ??= db.query(`
    SELECT pg_advisory_xact_lock(727001);
    CREATE TABLE IF NOT EXISTS docs (
      doctype text NOT NULL, name text NOT NULL, data jsonb NOT NULL,
      PRIMARY KEY (doctype, name));
    CREATE SEQUENCE IF NOT EXISTS driver_no;
  `).catch((e) => { ready = undefined; throw e; });
  return ready;
};
