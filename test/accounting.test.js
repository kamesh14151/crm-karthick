// Writes records: point DATABASE_URL at an empty test database.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../server/app.js';
import { db } from '../server/db.js';

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
after(async () => { server.close(); await db.end(); });
let cookie = '';
const id = Date.now();

async function call(method, body) {
  const res = await fetch(`${base}/api/method/${method}`, {
    method: 'POST', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
  });
  return { status: res.status, body: await res.json() };
}
const save = async (doc, action = 'Save') => {
  const r = await call('frappe.desk.form.save.savedocs', { doc: JSON.stringify(doc), action });
  return { ...r, doc: r.body.docs?.[0] };
};
const cancel = (doctype, name) => call('frappe.desk.form.save.cancel', { doctype, name });
const stored = async (doctype, name) =>
  (await db.query('SELECT data FROM docs WHERE doctype=$1 AND name=$2', [doctype, name])).rows[0]?.data;
const ledger = async (voucher) => (await db.query(
  "SELECT data FROM docs WHERE doctype='GL Entry' AND data->>'voucher_no'=$1 ORDER BY name", [voucher])).rows.map((r) => r.data);

const customer = `Cust ${id}`;
const invoice = (extra) => ({
  doctype: 'Sales Invoice', __islocal: 1, naming_series: 'ACC-SINV-.YYYY.-', company: 'Demo Transport',
  customer, posting_date: '2026-12-01', due_date: '2099-01-01', currency: 'INR', conversion_rate: 1,
  debit_to: 'Debtors - DT', selling_price_list: 'Standard Selling', price_list_currency: 'INR', plc_conversion_rate: 1,
  items: [{ item_code: 'TRANSPORT', item_name: 'Transport Service', description: 'Trip', qty: 3, rate: 333.33, amount: 1, base_rate: 1, base_amount: 1,
    uom: 'Nos', conversion_factor: 1, income_account: 'Sales - DT', cost_center: 'Main - DT' }],
  taxes: [{ charge_type: 'On Net Total', account_head: 'Output CGST - DT', description: 'CGST', rate: 2.5 }],
  grand_total: 1, base_grand_total: 1, base_net_total: 1, ...extra,
});
const payment = (inv, amount) => ({
  doctype: 'Payment Entry', __islocal: 1, naming_series: 'ACC-PAY-.YYYY.-', company: 'Demo Transport',
  payment_type: 'Receive', party_type: 'Customer', party: customer, posting_date: '2026-12-02',
  paid_from: 'Debtors - DT', paid_to: 'Cash - DT', paid_amount: amount, received_amount: amount,
  source_exchange_rate: 1, target_exchange_rate: 1, base_paid_amount: 1, base_received_amount: 1,
  paid_from_account_currency: 'INR', paid_to_account_currency: 'INR',
  references: [{ reference_doctype: 'Sales Invoice', reference_name: inv, allocated_amount: amount }],
});

test('setup', async () => {
  const res = await fetch(`${base}/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ pwd: process.env.APP_PASSWORD }).toString(),
  });
  cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const c = await save({ doctype: 'Customer', __islocal: 1, customer_name: customer, customer_type: 'Company' });
  assert.equal(c.status, 200, JSON.stringify(c.body));
});

let inv;
test('invoice totals are worked out on the server and posted on submit', async () => {
  const draft = await save(invoice());
  assert.equal(draft.status, 200, JSON.stringify(draft.body));
  assert.equal(draft.doc.net_total, 999.99);
  assert.equal(draft.doc.grand_total, 1024.99);
  assert.equal(draft.doc.rounded_total, 1025);
  assert.equal((await ledger(draft.doc.name)).length, 0);
  const done = await save(draft.doc, 'Submit');
  assert.equal(done.doc.docstatus, 1, JSON.stringify(done.body));
  inv = done.doc.name;
  const lines = await ledger(inv);
  const sum = (k) => Math.round(lines.reduce((a, l) => a + l[k], 0) * 100);
  assert.equal(sum('debit'), sum('credit'));
  assert.equal(sum('debit'), 102500);
  assert.equal((await save(done.doc)).status, 417, 'submitted documents are locked');
});

test('payments settle once, never overpay, and cancel in order', async () => {
  const both = await Promise.all([save(payment(inv, 1000), 'Submit'), save(payment(inv, 1000), 'Submit')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 417]);
  const paid = both.find((r) => r.status === 200).doc.name;
  assert.equal((await stored('Sales Invoice', inv)).outstanding_amount, 25);
  assert.equal((await stored('Sales Invoice', inv)).status, 'Partly Paid');
  assert.equal((await cancel('Sales Invoice', inv)).status, 417);
  assert.equal((await cancel('Payment Entry', paid)).status, 200);
  assert.equal((await stored('Sales Invoice', inv)).outstanding_amount, 1025);
  assert.equal((await cancel('Sales Invoice', inv)).status, 200);
  assert.ok((await ledger(inv)).every((l) => l.is_cancelled === 1));
});

test('books cannot be unbalanced, deleted or typed in directly', async () => {
  const row = (account, dr, cr) => ({ account, debit_in_account_currency: dr, credit_in_account_currency: cr });
  const bad = await save({
    doctype: 'Journal Entry', __islocal: 1, voucher_type: 'Journal Entry', naming_series: 'ACC-JV-.YYYY.-',
    company: 'Demo Transport', posting_date: '2026-12-01',
    accounts: [row('Fuel Expenses - DT', 100, 0), row('Cash - DT', 0, 90)],
  }, 'Submit');
  assert.equal(bad.status, 417);
  assert.equal((await call('frappe.client.delete', { doctype: 'Sales Invoice', name: inv })).status, 417);
  assert.equal((await save({ doctype: 'GL Entry', __islocal: 1 })).status, 417);
  const [line] = await ledger(inv);
  assert.equal((await call('frappe.client.delete', { doctype: 'GL Entry', name: line.name })).status, 417);
});
