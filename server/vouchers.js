// Draft, submit and cancel for documents that carry line items or move money.
import { db } from './db.js';
import { meta, known, cleanDoc, Problem, today, now } from './docs.js';
import { priceInvoice, invoiceLines, paymentLines, journalLines, invoiceStatus, paise, rupees, payableOf, Refused } from './ledger.js';
import { company } from './masters.js';
import { cacheInvalidate } from './cache.js';

export const VOUCHERS = ['Sales Invoice', 'Purchase Invoice', 'Payment Entry', 'Journal Entry', 'Delivery Trip'];
const refuse = (m) => { throw new Refused(m); };
function build(input) {
  const dt = known(input.doctype);
  const data = cleanDoc(dt, input);
  if (input.amended_from) data.amended_from = input.amended_from;
  return { ...data, doctype: dt.name };
}

const load = async (q, doctype, name) =>
  (await q.query('SELECT data FROM docs WHERE doctype=$1 AND name=$2', [doctype, name])).rows[0]?.data;
const put = (q, doc) =>
  q.query('INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT (doctype,name) DO UPDATE SET data=EXCLUDED.data',
    [doc.doctype, doc.name, doc]);

async function nextName(q, doc) {
  const series = doc.naming_series || meta[doc.doctype].docs[0].autoname;
  const prefix = String(series).replace('.YYYY.', (doc.posting_date || today()).slice(0, 4)).replace(/\.?#+$/, '').replace(/\./g, '');
  // A counter row, so a deleted draft's number is never handed out again.
  const { rows } = await q.query(
    `INSERT INTO docs (doctype,name,data) VALUES ('__Series',$1,'{"n":1}')
     ON CONFLICT (doctype,name) DO UPDATE SET data = jsonb_build_object('n', (docs.data->>'n')::int + 1)
     RETURNING data->>'n' AS n`, [prefix]);
  let n = Number(rows[0].n);
  while (await load(q, doc.doctype, `${prefix}${String(n).padStart(5, '0')}`)) n += 1;
  return `${prefix}${String(n).padStart(5, '0')}`;
}

async function account(q, name, label, types) {
  const a = name && await load(q, 'Account', name);
  if (!a || Number(a.is_group)) refuse(`${label}: choose a ledger account${name ? ` (not "${name}")` : ''}`);
  if (types && !types.includes(a.account_type)) refuse(`${label}: ${name} is not a ${types.join(' or ')} account`);
  return a;
}

async function checkInvoice(q, doc) {
  const sales = doc.doctype === 'Sales Invoice';
  const [partyType, party, field] = sales ? ['Customer', doc.customer, 'debit_to'] : ['Supplier', doc.supplier, 'credit_to'];
  if (!party || !await load(q, partyType, party)) refuse(`Choose an existing ${partyType.toLowerCase()}`);
  doc[field] ||= sales ? company.default_receivable_account : company.default_payable_account;
  await account(q, doc[field], field, [sales ? 'Receivable' : 'Payable']);
  for (const r of doc.items ?? []) {
    if (sales) r.income_account ||= company.default_income_account;
    else r.expense_account ||= company.default_expense_account;
    await account(q, sales ? r.income_account : r.expense_account, `Row ${r.idx}`);
  }
  for (const r of doc.taxes ?? []) await account(q, r.account_head, `Tax row ${r.idx}`);
  priceInvoice(doc);
  doc.posting_date ||= today();
  doc.due_date ||= doc.posting_date;
  doc[`${partyType.toLowerCase()}_name`] ||= party;
}

async function checkPayment(q, doc) {
  const receive = doc.payment_type === 'Receive';
  if (!receive && doc.payment_type !== 'Pay') refuse('Only Receive and Pay are ported');
  const partyType = receive ? 'Customer' : 'Supplier';
  if (doc.party_type !== partyType) refuse(`${doc.payment_type} needs party type ${partyType}`);
  if (!doc.party || !await load(q, partyType, doc.party)) refuse(`Choose an existing ${partyType.toLowerCase()}`);
  const paid = paise(doc.paid_amount);
  if (paid <= 0 || paid !== paise(doc.received_amount)) refuse('Enter the same positive paid and received amount');
  if (doc.deductions?.length || doc.taxes?.length || Number(doc.apply_tds)) refuse('Deductions, taxes and TDS are not ported');
  const partyAccount = receive ? doc.paid_from : doc.paid_to;
  await account(q, partyAccount, 'Party account', [receive ? 'Receivable' : 'Payable']);
  await account(q, receive ? doc.paid_to : doc.paid_from, 'Bank or cash account', ['Bank', 'Cash']);
  const invoiceType = receive ? 'Sales Invoice' : 'Purchase Invoice';
  const seen = new Set();
  let allocated = 0;
  for (const r of doc.references ?? []) {
    if (r.reference_doctype !== invoiceType) refuse(`Only ${invoiceType} references are ported`);
    if (seen.has(r.reference_name)) refuse(`${r.reference_name} is listed twice`);
    seen.add(r.reference_name);
    const inv = await load(q, invoiceType, r.reference_name);
    if (inv?.docstatus !== 1) refuse(`${r.reference_name} is not a submitted invoice`);
    if ((receive ? inv.customer : inv.supplier) !== doc.party) refuse(`${r.reference_name} belongs to another party`);
    if ((receive ? inv.debit_to : inv.credit_to) !== partyAccount) refuse(`${r.reference_name} uses a different account`);
    const amount = paise(r.allocated_amount);
    if (amount <= 0 || amount > paise(inv.outstanding_amount)) {
      refuse(`${r.reference_name}: allocate between 0 and ${inv.outstanding_amount}`);
    }
    allocated += amount;
  }
  if (allocated > paid) refuse('Allocated amount is more than the payment');
  Object.assign(doc, {
    total_allocated_amount: rupees(allocated), base_total_allocated_amount: rupees(allocated),
    unallocated_amount: rupees(paid - allocated), difference_amount: 0,
    base_paid_amount: rupees(paid), base_received_amount: rupees(paid), party_name: doc.party,
  });
  doc.posting_date ||= today();
}

async function checkJournal(q, doc) {
  journalLines(doc);
  for (const r of doc.accounts) {
    const a = await account(q, r.account, `Row ${r.idx}`);
    if (['Receivable', 'Payable'].includes(a.account_type) && !r.party) refuse(`Row ${r.idx}: ${r.account} needs a party`);
  }
}

const CHECKS = {
  'Sales Invoice': checkInvoice, 'Purchase Invoice': checkInvoice,
  'Payment Entry': checkPayment, 'Journal Entry': checkJournal,
};
const LINES = {
  'Sales Invoice': (d) => invoiceLines(d, company), 'Purchase Invoice': (d) => invoiceLines(d, company),
  'Payment Entry': paymentLines, 'Journal Entry': journalLines,
};

async function post(q, doc) {
  const lines = LINES[doc.doctype]?.(doc) ?? [];
  for (const [i, l] of lines.entries()) {
    if (!l.debit && !l.credit) continue;
    await put(q, {
      ...l, debit: rupees(l.debit), credit: rupees(l.credit),
      doctype: 'GL Entry', name: `GL-${doc.name}-${i + 1}`, docstatus: 1, is_cancelled: 0,
      company: doc.company || company.name, posting_date: doc.posting_date,
      voucher_type: doc.doctype, voucher_no: doc.name, creation: doc.modified, modified: doc.modified,
    });
  }
}

/** Moves invoice balances when a payment is submitted (sign 1) or cancelled (sign -1). */
async function settle(q, payment, sign) {
  for (const r of payment.references ?? []) {
    const inv = await load(q, r.reference_doctype, r.reference_name);
    const open = paise(inv.outstanding_amount) - sign * paise(r.allocated_amount);
    inv.outstanding_amount = rupees(open);
    inv.paid_amount = rupees(payableOf(inv) - open);
    inv.status = invoiceStatus(inv, today());
    inv.modified = now();
    await put(q, inv);
  }
}

// One money change at a time, so two payments cannot both settle the same balance.
async function locked(work) {
  const q = await db.connect();
  try {
    await q.query('BEGIN');
    await q.query('SELECT pg_advisory_xact_lock(727002)');
    const out = await work(q);
    await q.query('COMMIT');
    await cacheInvalidate(['home:', 'accounts:', 'assets:', 'list:']);
    return out;
  } catch (err) {
    await q.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    q.release();
  }
}

export async function saveVoucher(input, action = 'Save') {
  if (!['Save', 'Submit'].includes(action)) refuse('Changes after submitting are not ported. Cancel and amend instead.');
  return locked(async (q) => {
    const isNew = Boolean(input.__islocal) || !input.name;
    const old = isNew ? null : await load(q, input.doctype, input.name);
    if (!isNew && !old) throw new Problem(`${input.doctype} ${input.name} not found`, 404, 'DoesNotExistError');
    if (old?.docstatus) refuse('This document is already submitted or cancelled');
    if (old && old.modified !== input.modified) refuse('This record changed after you opened it. Refresh and try again.');
    const doc = build(input);
    if (doc.amended_from) {
      const from = await load(q, doc.doctype, doc.amended_from);
      if (from?.docstatus !== 2) refuse('Only a cancelled document can be amended');
    }
    doc.company ||= company.name;
    await CHECKS[doc.doctype]?.(q, doc);
    const stamp = now();
    doc.name = old?.name ?? await nextName(q, doc);
    Object.assign(doc, {
      docstatus: action === 'Submit' ? 1 : 0, idx: 0, _liked_by: old?._liked_by ?? '[]',
      owner: old?.owner ?? 'Administrator', creation: old?.creation ?? stamp,
      modified: stamp, modified_by: 'Administrator',
    });
    for (const value of Object.values(doc)) {
      if (Array.isArray(value)) for (const row of value) Object.assign(row, { parent: doc.name, docstatus: doc.docstatus });
    }
    if (doc.doctype.endsWith('Invoice')) doc.status = doc.docstatus ? invoiceStatus(doc, today()) : 'Draft';
    if (doc.doctype === 'Payment Entry') doc.status = doc.docstatus ? 'Submitted' : 'Draft';
    if (doc.doctype === 'Delivery Trip') doc.status = doc.docstatus ? 'Scheduled' : 'Draft';
    if (doc.docstatus === 1) {
      await post(q, doc);
      if (doc.doctype === 'Payment Entry') await settle(q, doc, 1);
    }
    await put(q, doc);
    return doc;
  });
}

export async function cancelVoucher(doctype, name) {
  if (!VOUCHERS.includes(doctype)) refuse(`${doctype} cannot be cancelled`);
  return locked(async (q) => {
    const doc = await load(q, doctype, name);
    if (doc?.docstatus !== 1) refuse('Only a submitted document can be cancelled');
    if (doctype.endsWith('Invoice') && paise(doc.outstanding_amount) !== payableOf(doc)) {
      refuse('Cancel the payments against this invoice first');
    }
    if (doctype === 'Payment Entry') await settle(q, doc, -1);
    await q.query(
      `UPDATE docs SET data = data || '{"is_cancelled":1}'::jsonb WHERE doctype='GL Entry' AND data->>'voucher_no'=$1 AND data->>'voucher_type'=$2`,
      [name, doctype]);
    Object.assign(doc, { docstatus: 2, modified: now() });
    if (doc.status) doc.status = 'Cancelled';
    for (const value of Object.values(doc)) if (Array.isArray(value)) for (const row of value) row.docstatus = 2;
    await put(q, doc);
    return doc;
  });
}
