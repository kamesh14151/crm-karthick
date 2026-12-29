// Pure accounting rules: totals and ledger lines. No database here.
// Money is worked out in paise (integers). Rounding is half-to-even, ERPNext's default.
export class Refused extends Error {
  constructor(message) {
    super(message);
    this.status = 417;
    this.type = 'ValidationError';
  }
}
const refuse = (m) => { throw new Refused(m); };

export function bankers(x) {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (Math.abs(diff - 0.5) < 1e-7) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(x);
}
export const paise = (v) => {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) refuse('Amounts must be numbers');
  return bankers(n * 100);
};
export const rupees = (p) => p / 100;

const INVOICE_UNSUPPORTED = [
  'is_return', 'is_pos', 'is_paid', 'update_stock', 'discount_amount', 'additional_discount_percentage',
  'write_off_amount', 'total_advance', 'redeem_loyalty_points', 'apply_tds', 'is_reverse_charge',
];

/** Recomputes every total from the rows, so the browser's figures are never trusted. */
export function priceInvoice(doc) {
  for (const f of INVOICE_UNSUPPORTED) if (Number(doc[f])) refuse(`"${f}" is not ported to Node yet`);
  if ((doc.currency && doc.currency !== 'INR') || (doc.conversion_rate && Number(doc.conversion_rate) !== 1)) {
    refuse('Only INR invoices are ported');
  }
  if (doc.is_opening === 'Yes') refuse('Opening invoices are not ported');
  if (!doc.items?.length) refuse('Add at least one item');
  if (doc.advances?.some((a) => Number(a.allocated_amount))) refuse('Advance allocation is not ported');

  let net = 0;
  let qty = 0;
  for (const row of doc.items) {
    if (!(Number(row.qty) > 0)) refuse(`Row ${row.idx}: quantity must be more than 0`);
    if (!(Number(row.rate) >= 0)) refuse(`Row ${row.idx}: rate cannot be negative`);
    if (row.item_tax_template) refuse(`Row ${row.idx}: item tax templates are not ported`);
    const amount = bankers(Number(row.qty) * paise(row.rate));
    for (const k of ['amount', 'base_amount', 'net_amount', 'base_net_amount']) row[k] = rupees(amount);
    for (const k of ['base_rate', 'net_rate', 'base_net_rate']) row[k] = Number(row.rate);
    net += amount;
    qty += Number(row.qty);
  }

  let tax = 0;
  for (const row of doc.taxes ?? []) {
    if (Number(row.included_in_print_rate)) refuse('Tax-inclusive rates are not ported');
    if (row.add_deduct_tax === 'Deduct') refuse('Tax deductions are not ported');
    if (row.category && row.category !== 'Total') refuse('Valuation taxes are not ported');
    let amount;
    if (row.charge_type === 'On Net Total') amount = bankers((net * Number(row.rate || 0)) / 100);
    else if (row.charge_type === 'Actual') amount = paise(row.tax_amount);
    else refuse(`Tax type "${row.charge_type}" is not ported`);
    if (amount < 0) refuse('Tax cannot be negative');
    tax += amount;
    for (const k of ['tax_amount', 'base_tax_amount', 'tax_amount_after_discount_amount',
      'base_tax_amount_after_discount_amount']) row[k] = rupees(amount);
    row.total = row.base_total = rupees(net + tax);
  }

  const grand = net + tax;
  const rounded = Number(doc.disable_rounded_total) ? 0 : bankers(grand / 100) * 100;
  const payable = rounded || grand;
  if (payable <= 0) refuse('Invoice total must be more than 0');
  Object.assign(doc, {
    currency: 'INR', conversion_rate: 1, total_qty: qty,
    total: rupees(net), base_total: rupees(net), net_total: rupees(net), base_net_total: rupees(net),
    total_taxes_and_charges: rupees(tax), base_total_taxes_and_charges: rupees(tax),
    grand_total: rupees(grand), base_grand_total: rupees(grand),
    rounded_total: rupees(rounded), base_rounded_total: rupees(rounded),
    rounding_adjustment: rupees(rounded ? rounded - grand : 0),
    base_rounding_adjustment: rupees(rounded ? rounded - grand : 0),
    outstanding_amount: rupees(payable), paid_amount: 0,
  });
  return doc;
}

export const payableOf = (inv) => paise(inv.rounded_total || inv.grand_total);

export function invoiceStatus(inv, today) {
  const open = paise(inv.outstanding_amount);
  if (open <= 0) return 'Paid';
  if (inv.due_date && inv.due_date < today) return 'Overdue';
  return open < payableOf(inv) ? 'Partly Paid' : 'Unpaid';
}

const line = (account, debit, credit, extra = {}) => ({ account, debit, credit, ...extra });

export function invoiceLines(doc, company) {
  const sales = doc.doctype === 'Sales Invoice';
  const party = sales
    ? { party_type: 'Customer', party: doc.customer, account: doc.debit_to }
    : { party_type: 'Supplier', party: doc.supplier, account: doc.credit_to };
  const side = (account, amount, extra) =>
    sales ? line(account, 0, amount, extra) : line(account, amount, 0, extra);
  const total = payableOf(doc);
  const own = {
    party_type: party.party_type, party: party.party,
    against_voucher_type: doc.doctype, against_voucher: doc.name,
  };
  const lines = [sales ? line(party.account, total, 0, own) : line(party.account, 0, total, own)];
  for (const r of doc.items) {
    lines.push(side(sales ? r.income_account : r.expense_account, paise(r.base_net_amount),
      { cost_center: r.cost_center || company.cost_center }));
  }
  for (const r of doc.taxes ?? []) {
    lines.push(side(r.account_head, paise(r.tax_amount), { cost_center: r.cost_center || company.cost_center }));
  }
  const diff = paise(doc.rounding_adjustment);
  if (diff) {
    const amount = sales ? diff : -diff;
    lines.push(line(company.round_off_account, amount < 0 ? -amount : 0, amount > 0 ? amount : 0,
      { cost_center: company.cost_center }));
  }
  return lines;
}

export function paymentLines(doc) {
  const paid = paise(doc.paid_amount);
  const receive = doc.payment_type === 'Receive';
  const partyAccount = receive ? doc.paid_from : doc.paid_to;
  const bank = receive ? doc.paid_to : doc.paid_from;
  const party = { party_type: doc.party_type, party: doc.party };
  const partyLine = (amount, extra) =>
    receive ? line(partyAccount, 0, amount, extra) : line(partyAccount, amount, 0, extra);
  const lines = [receive ? line(bank, paid, 0) : line(bank, 0, paid)];
  let allocated = 0;
  for (const r of doc.references ?? []) {
    const amount = paise(r.allocated_amount);
    allocated += amount;
    lines.push(partyLine(amount,
      { ...party, against_voucher_type: r.reference_doctype, against_voucher: r.reference_name }));
  }
  if (paid > allocated) lines.push(partyLine(paid - allocated, party));
  return lines;
}

export function journalLines(doc) {
  if (!(doc.accounts?.length >= 2)) refuse('A journal entry needs at least two rows');
  let debit = 0;
  let credit = 0;
  const lines = doc.accounts.map((r) => {
    const d = paise(r.debit_in_account_currency);
    const c = paise(r.credit_in_account_currency);
    if (d < 0 || c < 0 || (d > 0) === (c > 0)) refuse(`Row ${r.idx}: enter either a debit or a credit`);
    if (r.reference_type) refuse('Use a Payment Entry to settle invoices');
    if (r.exchange_rate && Number(r.exchange_rate) !== 1) refuse('Only INR entries are ported');
    debit += d;
    credit += c;
    r.debit = rupees(d);
    r.credit = rupees(c);
    return line(r.account, d, c, {
      party_type: r.party_type, party: r.party, cost_center: r.cost_center,
    });
  });
  if (debit !== credit) refuse(`Debit (${rupees(debit)}) and credit (${rupees(credit)}) must match`);
  doc.total_debit = rupees(debit);
  doc.total_credit = rupees(credit);
  doc.difference = 0;
  return lines;
}
