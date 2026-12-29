// Chart of accounts and defaults exported from ERPNext for the demo company.
import { readFileSync } from 'node:fs';
import { db } from './db.js';

const masters = JSON.parse(readFileSync(new URL('../fixtures/erp/masters.json', import.meta.url)));

export const company = {
  name: 'Demo Transport',
  abbr: 'DT',
  default_receivable_account: 'Debtors - DT',
  default_payable_account: 'Creditors - DT',
  default_income_account: 'Sales - DT',
  default_expense_account: 'Cost of Goods Sold - DT',
  default_cash_account: 'Cash - DT',
  default_bank_account: 'Transport Bank - DT',
  round_off_account: 'Round Off - DT',
  cost_center: 'Main - DT',
};

let ready;
export function ensureMasters() {
  ready ??= (async () => {
    const rows = Object.entries(masters).flatMap(([doctype, list]) => list.map((d) => ({ doctype, ...d })));
    for (const name of ['Standard Selling', 'Standard Buying']) {
      rows.push({ doctype: 'Price List', name, price_list_name: name, currency: 'INR', enabled: 1 });
    }
    // Existing records win: this only fills what is missing.
    await db.query(
      `INSERT INTO docs (doctype,name,data)
       SELECT r->>'doctype', r->>'name', r FROM jsonb_array_elements($1::jsonb) AS r
       ON CONFLICT DO NOTHING`, [JSON.stringify(rows)]);
  })().catch((e) => { ready = undefined; throw e; });
  return ready;
}
