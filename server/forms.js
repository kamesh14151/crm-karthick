// The look-ups ERPNext's invoice, payment and journal screens make while you type.
import { db } from './db.js';
import { today } from './docs.js';
import { company } from './masters.js';
import { VOUCHERS, saveVoucher, cancelVoucher } from './vouchers.js';

const parse = (v, fallback) => (v === undefined || v === '' ? fallback : typeof v === 'string' ? JSON.parse(v) : v);
const load = async (doctype, name) =>
  (await db.query('SELECT data FROM docs WHERE doctype=$1 AND name=$2', [doctype, name])).rows[0]?.data;
const all = async (doctype) => (await db.query('SELECT data FROM docs WHERE doctype=$1', [doctype])).rows.map((r) => r.data);

const partyAccount = (type) => (type === 'Supplier' ? company.default_payable_account : company.default_receivable_account);

async function openInvoices(partyType, party) {
  const doctype = partyType === 'Supplier' ? 'Purchase Invoice' : 'Sales Invoice';
  const key = partyType === 'Supplier' ? 'supplier' : 'customer';
  return (await all(doctype)).filter((i) => i.docstatus === 1 && i[key] === party && Number(i.outstanding_amount) > 0);
}

const reference = (inv) => ({
  reference_doctype: inv.doctype, reference_name: inv.name, voucher_type: inv.doctype, voucher_no: inv.name,
  due_date: inv.due_date, total_amount: inv.rounded_total || inv.grand_total,
  invoice_amount: inv.rounded_total || inv.grand_total,
  outstanding_amount: inv.outstanding_amount, allocated_amount: inv.outstanding_amount, exchange_rate: 1,
  account: inv.debit_to || inv.credit_to,
});

async function paymentFor({ dt, dn, party_amount: partAmount }) {
  const inv = await load(dt, dn);
  const sales = dt === 'Sales Invoice';
  const amount = Number(partAmount || inv.outstanding_amount);
  const party = sales ? inv.customer : inv.supplier;
  const own = sales ? inv.debit_to : inv.credit_to;
  const bank = company.default_bank_account;
  return {
    doctype: 'Payment Entry', __islocal: 1, __unsaved: 1, docstatus: 0, owner: 'Administrator',
    naming_series: 'ACC-PAY-.YYYY.-', company: company.name, posting_date: today(), reference_date: today(),
    payment_type: sales ? 'Receive' : 'Pay', party_type: sales ? 'Customer' : 'Supplier', party, party_name: party,
    paid_from: sales ? own : bank, paid_to: sales ? bank : own,
    paid_from_account_type: sales ? 'Receivable' : 'Bank', paid_to_account_type: sales ? 'Bank' : 'Payable',
    paid_from_account_currency: 'INR', paid_to_account_currency: 'INR',
    source_exchange_rate: 1, target_exchange_rate: 1,
    paid_amount: amount, received_amount: amount, base_paid_amount: amount, base_received_amount: amount,
    total_allocated_amount: amount, base_total_allocated_amount: amount, status: 'Draft',
    references: [{ ...reference(inv), allocated_amount: amount, doctype: 'Payment Entry Reference',
      parentfield: 'references', parenttype: 'Payment Entry', idx: 1, __islocal: 1 }],
    taxes: [], deductions: [],
  };
}

async function fillItem(a) {
  const doc = parse(a.docs);
  const args = parse(a.args, {});
  const row = doc.items?.[Number(args.item_idx ?? a.item_idx) - 1];
  const item = row?.item_code && await load('Item', row.item_code);
  if (item) {
    const uom = item.stock_uom || 'Nos';
    Object.assign(row, {
      item_name: item.item_name || item.name, description: item.description || item.item_name || item.name,
      item_group: item.item_group, stock_uom: uom, uom, conversion_factor: 1, qty: row.qty || 1,
      cost_center: row.cost_center || company.cost_center, item_tax_rate: '{}',
      ...(doc.doctype === 'Purchase Invoice'
        ? { expense_account: company.default_expense_account }
        : { income_account: company.default_income_account }),
    });
    row.rate = Number(row.rate || item.standard_rate || 0);
    row.price_list_rate = row.rate;
    row.amount = row.rate * row.qty;
    row.stock_qty = row.qty;
  }
  return { docs: [doc] };
}

const invoiceDefaults = (a) => {
  const supplier = a.party_type === 'Supplier';
  return {
    [supplier ? 'supplier' : 'customer']: a.party,
    [supplier ? 'supplier_name' : 'customer_name']: a.party,
    [supplier ? 'credit_to' : 'debit_to']: partyAccount(a.party_type),
    due_date: a.posting_date || today(), currency: 'INR', price_list_currency: 'INR',
    [supplier ? 'buying_price_list' : 'selling_price_list']: supplier ? 'Standard Buying' : 'Standard Selling',
  };
};

const accountInfo = async (name) => {
  const a = await load('Account', name);
  return { account_type: a?.account_type || '', account_currency: 'INR', account_balance: 0, root_type: a?.root_type };
};

const PE = 'erpnext.accounts.doctype.payment_entry.payment_entry.';
const none = () => ({});
const value = (v) => () => ({ message: v });

export const formMethods = {
  'frappe.desk.form.save.cancel': async (a) => ({ docs: [await cancelVoucher(a.doctype, a.name)] }),
  'frappe.desk.form.linked_with.get_submitted_linked_docs': value({ docs: [], count: 0 }),
  run_doc_method: async (a) =>
    (a.method === 'process_item_selection' ? fillItem(a) : { docs: [parse(a.docs)] }),

  'frappe.client.is_document_amended': async (a) =>
    ({ message: (await all(a.doctype)).some((d) => d.amended_from === a.docname) }),
  'frappe.contacts.doctype.address.address.get_address_display': async (a) => {
    const ad = await load('Address', a.address_dict);
    const lines = ad ? [ad.address_line1, ad.address_line2, ad.city, ad.state, ad.pincode, ad.country] : [];
    const safe = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return { message: lines.filter(Boolean).map(safe).join('<br>') };
  },

  'erpnext.accounts.party.get_party_details': async (a) => ({ message: invoiceDefaults(a) }),
  'erpnext.accounts.party.get_party_account': (a) => ({ message: partyAccount(a.party_type) }),
  'erpnext.accounts.party.get_due_date': (a) => ({ message: a.posting_date || today() }),
  [`${PE}get_payment_entry`]: async (a) => ({ message: await paymentFor(a) }),
  [`${PE}get_party_details`]: async (a) => {
    const account = partyAccount(a.party_type);
    return { message: { party_account: account, party_name: a.party, party_account_currency: 'INR',
      party_balance: 0, account_balance: 0, party_bank_account: null, bank_account: null,
      ...await accountInfo(account), party_account_type: a.party_type === 'Supplier' ? 'Payable' : 'Receivable' } };
  },
  [`${PE}get_account_details`]: async (a) => ({ message: await accountInfo(a.account) }),
  [`${PE}get_company_defaults`]: value({ write_off_account: null, exchange_gain_loss_account: null, cost_center: company.cost_center }),
  [`${PE}get_outstanding_reference_documents`]: async (a) => {
    const args = parse(a.args, {});
    return { message: (await openInvoices(args.party_type, args.party)).map(reference) };
  },
  'erpnext.accounts.doctype.journal_entry.journal_entry.get_default_bank_cash_account': async (a) => {
    const name = a.account_type === 'Cash' ? company.default_cash_account : company.default_bank_account;
    return { message: { account: name, ...await accountInfo(name), balance: 0 } };
  },
  'erpnext.accounts.doctype.journal_entry.journal_entry.get_account_details_and_party_type': async (a) =>
    ({ message: { party_type: '', party: '', exchange_rate: 1, bank_account: null, ...await accountInfo(a.account) } }),
  'erpnext.setup.utils.get_exchange_rate': value(1),

  'erpnext.stock.get_item_details.apply_price_list': value({ parent: { price_list_currency: 'INR', plc_conversion_rate: 1 }, children: [] }),
  'erpnext.stock.get_item_details.get_item_tax_template': none,
  'erpnext.stock.get_item_details.get_item_tax_map': value('{}'),
  'erpnext.accounts.doctype.pricing_rule.pricing_rule.apply_pricing_rule': value([]),
  'erpnext.controllers.accounts_controller.get_tax_rate': async (a) =>
    ({ message: { tax_rate: 0, account_name: (await load('Account', a.account_head))?.account_name } }),
  'erpnext.controllers.accounts_controller.get_default_taxes_and_charges': value({ taxes_and_charges: null, taxes: null }),
  'erpnext.controllers.taxes_and_totals.get_round_off_applicable_accounts': none,
  'erpnext.controllers.taxes_and_totals.get_rounding_tax_settings': value(0),
  'erpnext.stock.doctype.stock_settings.stock_settings.get_enable_stock_uom_editing': value({}),
  'erpnext.accounts.doctype.accounting_dimension.accounting_dimension.get_dimensions_for_user': value([[], {}]),
  'erpnext.accounts.doctype.unreconcile_payment.unreconcile_payment.doc_has_references': value(0),
  'erpnext.accounts.doctype.sales_invoice.sales_invoice.get_loyalty_programs': value([]),
  'erpnext.setup.doctype.company.company.get_default_company_address': none,
  'erpnext.setup.doctype.company.company.get_billing_shipping_address': value({ primary_address: null, shipping_address: null }),
  'erpnext.accounts.custom.address.get_shipping_address': none,
};

export { VOUCHERS, saveVoucher };
