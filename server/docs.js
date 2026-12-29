import { randomUUID } from 'node:crypto';
// Stores records in Postgres and applies the rules ERPNext's form definitions declare.
import { readFileSync } from 'node:fs';
import { db } from './db.js';
import { cacheGet, cacheSet, cacheInvalidate, getCacheStatus } from './cache.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../fixtures/${f}`, import.meta.url)));
export const docinfo = read('docinfo.json');
const dashboardBundle = read('accounts_dashboard.json');
const assetsDashboardBundle = read('assets_dashboard.json');
const dashboardMetas = read('dashboard_metas.json');
const homeCards = read('home_cards.json');
const setupPack = read('setup_pack.json');
const transportHpPack = read('transport_hp_pack.json');
const remainingPack = read('remaining_pack.json');

export const meta = {
  Vehicle: read('Vehicle.json'),
  Driver: read('Driver.json'),
  Company: read('Company.json'),
  Country: read('Country.json'),
  Currency: read('Currency.json'),
  UOM: read('UOM.json'),
  Role: read('Role.json'),
  Customer: read('Customer.json'),
  Supplier: read('Supplier.json'),
  Address: read('Address.json'),
  'Delivery Trip': read('Delivery Trip.json'),
  Shipment: read('Shipment.json'),
  'Delivery Note': read('Delivery Note.json'),
  Asset: read('Asset.json'),
  'Asset Depreciation Schedule': read('Asset Depreciation Schedule.json'),
  'Asset Movement': read('Asset Movement.json'),
  Report: read('Report.json'),
  'Delivery Settings': read('Delivery Settings.json'),
  'Global Defaults': read('Global Defaults.json'),
  'Print Settings': read('Print Settings.json'),
  'System Settings': read('System Settings.json'),
  User: read('User.json'),
  ...setupPack,
  ...dashboardMetas,
  ...transportHpPack,
  ...remainingPack,
  // Real ERPNext definitions, with their line-item tables.
  ...Object.fromEntries(['Sales Invoice', 'Purchase Invoice', 'Payment Entry', 'Journal Entry', 'Delivery Trip', 'Item', 'Cost Center']
    .map((n) => [n, read(`erp/${n}.json`)])),
};

const SEED_MODES_OF_PAYMENT = [
  { mode_of_payment: 'Cash', type: 'Cash', enabled: 1 },
  { mode_of_payment: 'Bank Transfer', type: 'Bank', enabled: 1 },
  { mode_of_payment: 'UPI', type: 'Bank', enabled: 1 },
  { mode_of_payment: 'Cheque', type: 'Bank', enabled: 1 },
  { mode_of_payment: 'FASTag', type: 'General', enabled: 1 },
];
const SEED_FISCAL_YEARS = [
  { year: '2025-2026', year_start_date: '2025-04-01', year_end_date: '2026-03-31', disabled: 0 },
  { year: '2026-2027', year_start_date: '2026-04-01', year_end_date: '2027-03-31', disabled: 0 },
];
const SEED_ASSET_CATEGORIES = [
  { asset_category_name: 'Heavy Trucks', depreciation_method: 'Straight Line', useful_life_months: 96, enable_cwip_accounting: 0 },
  { asset_category_name: 'Light Commercial Vehicles', depreciation_method: 'Straight Line', useful_life_months: 72, enable_cwip_accounting: 0 },
  { asset_category_name: 'Trailers & Containers', depreciation_method: 'Written Down Value', useful_life_months: 120, enable_cwip_accounting: 0 },
  { asset_category_name: 'Depot Equipment', depreciation_method: 'Straight Line', useful_life_months: 60, enable_cwip_accounting: 0 },
  { asset_category_name: 'IT & GPS Hardware', depreciation_method: 'Straight Line', useful_life_months: 36, enable_cwip_accounting: 0 },
];
const SEED_LOCATIONS = [
  { location_name: 'All Locations', is_group: 1, parent_location: '', area: 'India' },
  { location_name: 'Chennai Depot', is_group: 0, parent_location: 'All Locations', area: 'Tamil Nadu' },
  { location_name: 'Bengaluru Hub', is_group: 0, parent_location: 'All Locations', area: 'Karnataka' },
  { location_name: 'Pune Hub', is_group: 0, parent_location: 'All Locations', area: 'Maharashtra' },
  { location_name: 'Hyderabad Hub', is_group: 0, parent_location: 'All Locations', area: 'Telangana' },
  { location_name: 'Mumbai Yard', is_group: 0, parent_location: 'All Locations', area: 'Maharashtra' },
];
const SEED_TERRITORIES = [
  { territory_name: 'All Territories', is_group: 1, parent_territory: '' },
  { territory_name: 'South India', is_group: 0, parent_territory: 'All Territories' },
  { territory_name: 'West India', is_group: 0, parent_territory: 'All Territories' },
  { territory_name: 'North India', is_group: 0, parent_territory: 'All Territories' },
];
const SEED_CUSTOMER_GROUPS = [
  { customer_group_name: 'All Customer Groups', is_group: 1, parent_customer_group: '' },
  { customer_group_name: 'Industrial & Steel', is_group: 0, parent_customer_group: 'All Customer Groups' },
  { customer_group_name: 'Pharma & Cold Chain', is_group: 0, parent_customer_group: 'All Customer Groups' },
  { customer_group_name: 'FMCG & Agro', is_group: 0, parent_customer_group: 'All Customer Groups' },
  { customer_group_name: 'Automotive', is_group: 0, parent_customer_group: 'All Customer Groups' },
];
const SEED_ITEMS = [
  { item_code: 'DIESEL', item_name: 'Diesel Fuel', item_group: 'Fuel', stock_uom: 'Litre', standard_rate: 94.2, is_stock_item: 1, description: 'Commercial HSD diesel' },
  { item_code: 'TYRE-295', item_name: 'Radial Truck Tyre 295/80R22.5', item_group: 'Tyres', stock_uom: 'Unit', standard_rate: 21500, is_stock_item: 1, description: 'Heavy duty highway radial tyre' },
  { item_code: 'ENG-OIL-15W40', item_name: 'Engine Oil 15W-40', item_group: 'Lubricants', stock_uom: 'Litre', standard_rate: 380, is_stock_item: 1, description: 'Heavy diesel engine oil' },
  { item_code: 'BRAKE-PAD-HD', item_name: 'Heavy Duty Brake Pad Set', item_group: 'Spare Parts', stock_uom: 'Unit', standard_rate: 4850, is_stock_item: 1, description: 'Axle brake pad kit' },
  { item_code: 'FREIGHT-FTL', item_name: 'FTL Freight Haulage Service', item_group: 'Services', stock_uom: 'Km', standard_rate: 95, is_stock_item: 0, description: 'Full truckload transport service' },
];
const SEED_WAREHOUSES = [
  { warehouse_name: 'Chennai Fuel & Spares', company: 'Demo Transport', warehouse_type: 'Depot Store', city: 'Chennai', disabled: 0 },
  { warehouse_name: 'Bengaluru Maintenance Store', company: 'Demo Transport', warehouse_type: 'Spare Parts', city: 'Bengaluru', disabled: 0 },
  { warehouse_name: 'Pune Fuel Yard', company: 'Demo Transport', warehouse_type: 'Fuel Yard', city: 'Pune', disabled: 0 },
];

const SEED_BRANCHES = [
  { branch: 'Chennai Depot' },
  { branch: 'Bengaluru Hub' },
  { branch: 'Pune Hub' },
  { branch: 'Hyderabad Hub' },
];
const SEED_DEPARTMENTS = [
  { department_name: 'Fleet Operations', company: 'Demo Transport', disabled: 0 },
  { department_name: 'Dispatch', company: 'Demo Transport', disabled: 0 },
  { department_name: 'Maintenance', company: 'Demo Transport', disabled: 0 },
  { department_name: 'Accounts', company: 'Demo Transport', disabled: 0 },
  { department_name: 'Administration', company: 'Demo Transport', disabled: 0 },
];
const SEED_DESIGNATIONS = [
  { designation_name: 'Fleet Manager', description: 'Oversees vehicles, maintenance & compliance' },
  { designation_name: 'Dispatcher', description: 'Plans delivery trips and assigns drivers' },
  { designation_name: 'Senior Driver', description: 'Interstate heavy commercial driver' },
  { designation_name: 'Accountant', description: 'Handles freight billing & expenses' },
  { designation_name: 'Mechanic', description: 'Depot workshop technician' },
];
const SEED_LETTER_HEADS = [
  { letter_head_name: 'Demo Transport Standard', is_default: 1, disabled: 0, source: 'HTML', content: '<h3>Demo Transport</h3><p>Fleet &amp; Interstate Logistics</p>', footer: 'Thank you for shipping with us.' },
];
const SEED_CALL_TYPES = [
  { name1: 'Inbound Booking', amended_from: 'Customer pickup booking call' },
  { name1: 'Dispatch Update', amended_from: 'Driver en-route checkpoint update' },
  { name1: 'POD Confirmation', amended_from: 'Delivery proof confirmation call' },
];

const SEED_COUNTRIES = [
  { country_name: 'India', code: 'IN', date_format: 'dd-mm-yyyy', time_format: 'HH:mm:ss', time_zones: 'Asia/Kolkata' },
  { country_name: 'United States', code: 'US', date_format: 'mm-dd-yyyy', time_format: 'HH:mm:ss', time_zones: 'America/New_York' },
  { country_name: 'United Kingdom', code: 'GB', date_format: 'dd-mm-yyyy', time_format: 'HH:mm:ss', time_zones: 'Europe/London' },
  { country_name: 'United Arab Emirates', code: 'AE', date_format: 'dd-mm-yyyy', time_format: 'HH:mm:ss', time_zones: 'Asia/Dubai' },
  { country_name: 'Singapore', code: 'SG', date_format: 'dd-mm-yyyy', time_format: 'HH:mm:ss', time_zones: 'Asia/Singapore' },
];
const SEED_CURRENCIES = [
  { currency_name: 'INR', enabled: 1, symbol: '₹', fraction: 'Paisa', fraction_units: 100, number_format: '#,##,###.##' },
  { currency_name: 'USD', enabled: 1, symbol: '$', fraction: 'Cent', fraction_units: 100, number_format: '#,###.##' },
  { currency_name: 'AED', enabled: 1, symbol: 'د.إ', fraction: 'Fils', fraction_units: 100, number_format: '#,###.##' },
  { currency_name: 'EUR', enabled: 1, symbol: '€', fraction: 'Cent', fraction_units: 100, number_format: '#.###,##' },
  { currency_name: 'GBP', enabled: 1, symbol: '£', fraction: 'Penny', fraction_units: 100, number_format: '#,###.##' },
  { currency_name: 'SGD', enabled: 1, symbol: 'S$', fraction: 'Cent', fraction_units: 100, number_format: '#,###.##' },
];
const SEED_UOMS = [
  { uom_name: 'Litre', enabled: 1, must_be_whole_number: 0 },
  { uom_name: 'Kg', enabled: 1, must_be_whole_number: 0 },
  { uom_name: 'Ton', enabled: 1, must_be_whole_number: 0 },
  { uom_name: 'Km', enabled: 1, must_be_whole_number: 0 },
  { uom_name: 'Mile', enabled: 1, must_be_whole_number: 0 },
  { uom_name: 'Meter', enabled: 1, must_be_whole_number: 0 },
  { uom_name: 'Unit', enabled: 1, must_be_whole_number: 1 },
  { uom_name: 'Nos', enabled: 1, must_be_whole_number: 1 },
];
const SEED_ROLES = [
  { role_name: 'Administrator', disabled: 0, desk_access: 1, home_page: '/desk/setup/home' },
  { role_name: 'System Manager', disabled: 0, desk_access: 1, home_page: '/desk/setup/home' },
  { role_name: 'Fleet Manager', disabled: 0, desk_access: 1, home_page: '/desk/vehicle' },
  { role_name: 'Delivery Manager', disabled: 0, desk_access: 1, home_page: '/desk/delivery-trip' },
  { role_name: 'Delivery User', disabled: 0, desk_access: 1, home_page: '/desk/delivery-trip' },
  { role_name: 'Stock User', disabled: 0, desk_access: 1, home_page: '/desk/shipment' },
  { role_name: 'Accounts User', disabled: 0, desk_access: 1, home_page: '/desk/accounts/dashboard-view/Accounts' },
];

export const accountsDashboard = {
  dashboards: { ...dashboardBundle.dashboards, ...assetsDashboardBundle.dashboards },
  numberCards: { ...dashboardBundle.numberCards, ...assetsDashboardBundle.numberCards, ...homeCards },
  dashboardCharts: { ...dashboardBundle.dashboardCharts, ...assetsDashboardBundle.dashboardCharts },
};

const STANDARD_REPORTS = [
  { name: 'Fixed Asset Register', report_name: 'Fixed Asset Register', ref_doctype: 'Asset', report_type: 'Script Report', module: 'Assets', is_standard: 'Yes', disabled: 0 },
  { name: 'Asset Depreciation Ledger', report_name: 'Asset Depreciation Ledger', ref_doctype: 'Asset Depreciation Schedule', report_type: 'Script Report', module: 'Assets', is_standard: 'Yes', disabled: 0 },
  { name: 'Asset Activity', report_name: 'Asset Activity', ref_doctype: 'Asset Movement', report_type: 'Script Report', module: 'Assets', is_standard: 'Yes', disabled: 0 },
  { name: 'General Ledger', report_name: 'General Ledger', ref_doctype: 'GL Entry', report_type: 'Script Report', module: 'Accounts', is_standard: 'Yes', disabled: 0 },
  { name: 'Profit and Loss Statement', report_name: 'Profit and Loss Statement', ref_doctype: 'GL Entry', report_type: 'Script Report', module: 'Accounts', is_standard: 'Yes', disabled: 0 },
  { name: 'Balance Sheet', report_name: 'Balance Sheet', ref_doctype: 'GL Entry', report_type: 'Script Report', module: 'Accounts', is_standard: 'Yes', disabled: 0 },
  { name: 'Trial Balance', report_name: 'Trial Balance', ref_doctype: 'GL Entry', report_type: 'Script Report', module: 'Accounts', is_standard: 'Yes', disabled: 0 },
  { name: 'Accounts Receivable', report_name: 'Accounts Receivable', ref_doctype: 'Sales Invoice', report_type: 'Script Report', module: 'Accounts', is_standard: 'Yes', disabled: 0 },
  { name: 'Accounts Payable', report_name: 'Accounts Payable', ref_doctype: 'Purchase Invoice', report_type: 'Script Report', module: 'Accounts', is_standard: 'Yes', disabled: 0 },
  { name: 'Budget Variance Report', report_name: 'Budget Variance Report', ref_doctype: 'Cost Center', report_type: 'Script Report', module: 'Accounts', is_standard: 'Yes', disabled: 0 },
];

const def = (doctype) => meta[doctype]?.docs.find((d) => d.name === doctype);
const isSingle = (doctype) => Boolean(def(doctype)?.issingle);

// The only linked records that exist here.
export const links = {
  UOM: ['Litre', 'Nos', 'Kg', 'Unit', 'Km', 'Mile', 'Meter', 'Ton'],
  Company: [process.env.COMPANY_NAME || 'Demo Transport'],
  Country: ['India', 'United States', 'United Kingdom', 'United Arab Emirates', 'Singapore'],
  Currency: ['INR', 'USD', 'AED', 'EUR', 'GBP', 'SGD', 'AUD', 'CHF', 'CNY', 'JPY'],
  Language: ['en', 'hi', 'ta', 'fr', 'de', 'es'],
  'Print Format': ['Standard'],
  'Email Template': [],
};

export const languageNames = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  ta: 'தமிழ் (Tamil)',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
};

export class Problem extends Error {
  constructor(message, status = 417, type = 'ValidationError') {
    super(message);
    this.status = status;
    this.type = type;
  }
}

export function known(doctype) {
  if (!Object.hasOwn(meta, doctype)) throw new Problem(`${doctype} is not ported to Node yet`, 404);
  return def(doctype);
}

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const now = () =>
  new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }) + `.${String(Date.now() % 1000).padStart(3, '0')}000`;

function defaultUserDoc() {
  const stamp = now();
  return {
    doctype: 'User',
    name: 'Administrator',
    docstatus: 0,
    idx: 0,
    owner: 'Administrator',
    creation: stamp,
    modified: stamp,
    modified_by: 'Administrator',
    first_name: 'Administrator',
    middle_name: '',
    last_name: '',
    full_name: 'Administrator',
    username: 'administrator',
    email: 'admin@example.com',
    enabled: 1,
    user_type: 'System User',
    phone: '',
    mobile_no: '',
    bio: '',
    user_image: null,
    email_signature: '',
    desk_theme: 'Light',
    dock_mode: 'Pinned',
    language: 'en',
    time_zone: 'Asia/Kolkata',
    thread_notify: 1,
    send_me_a_copy: 0,
    send_read_receipt: 0,
    notifications: 1,
    search_bar: 1,
    show_my_space: 0,
    mute_sounds: 0,
    bulk_actions: 1,
    view_switcher: 1,
    form_sidebar: 1,
    timeline: 1,
    dashboard: 1,
    show_absolute_datetime_in_timeline: 0,
    form_navigation_buttons: 1,
    report_split_view: 1,
  };
}

export function clean(field, value) {
  const label = field.label || field.fieldname;
  if (value === undefined || value === null || value === '') {
    if (field.reqd) throw new Problem(`${label} is required`);
    return null;
  }
  if (['Int', 'Currency', 'Float', 'Check'].includes(field.fieldtype)) {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new Problem(`${label} must be a number`);
    return field.fieldtype === 'Int' || field.fieldtype === 'Check' ? Math.trunc(n) : n;
  }
  if (field.fieldtype === 'Table') {
    if (Array.isArray(value) && value.length === 0) return [];
    throw new Problem(`${label} is not ported to Node yet`);
  }
  if (field.fieldtype === 'Select' && field.options && !field.options.split('\n').includes(value)) {
    throw new Problem(`${label} has an invalid value`);
  }
  if (field.fieldtype === 'Date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Problem(`${label} is not a date`);
  if (field.fieldtype === 'Link' && ALL_DYNAMIC_LINKS.includes(field.options)) {
    return String(value);
  }
  if (field.fieldtype === 'Link' && links[field.options] && !links[field.options].includes(value)) {
    throw new Problem(`Could not find ${label}: ${value}`);
  }
  return String(value);
}

export const SKIP = ['Section Break', 'Column Break', 'Tab Break', 'HTML', 'Button', 'Image', 'Heading', 'Fold'];

const isTable = (f) => f.fieldtype === 'Table' || f.fieldtype === 'Table MultiSelect';

/** Cleans line-item rows against the child form's own definition. */
export function cleanRows(parent, field, rows) {
  const child = meta[parent].docs.find((d) => d.name === field.options);
  const list = rows ?? [];
  if (!Array.isArray(list)) throw new Problem(`${field.label} must be a list`);
  if (field.reqd && !list.length) throw new Problem(`${field.label} is required`);
  if (!list.length) return [];
  if (!child) throw new Problem(`${field.label} is not ported to Node yet`);
  return list.map((row, i) => {
    const out = { doctype: field.options, idx: i + 1, parentfield: field.fieldname, parenttype: parent, docstatus: 0 };
    for (const c of child.fields) {
      if (!SKIP.includes(c.fieldtype) && !isTable(c)) out[c.fieldname] = clean(c, row[c.fieldname]);
    }
    out.name = row.name && !String(row.name).startsWith('new-') ? row.name : randomUUID().replace(/-/g, '').slice(0, 10);
    return out;
  });
}

export function cleanDoc(dt, input) {
  const data = {};
  for (const f of dt.fields) {
    if (SKIP.includes(f.fieldtype)) continue;
    data[f.fieldname] = isTable(f) ? cleanRows(dt.name, f, input[f.fieldname]) : clean(f, input[f.fieldname]);
  }
  return data;
}

function singleDefaults(dt) {
  const stamp = now();
  const doc = {
    doctype: dt.name,
    name: dt.name,
    docstatus: 0,
    idx: 0,
    owner: 'Administrator',
    creation: stamp,
    modified: stamp,
    modified_by: 'Administrator',
  };
  for (const f of dt.fields) {
    if (SKIP.includes(f.fieldtype)) continue;
    if (f.default !== undefined && f.default !== null && f.default !== '') {
      doc[f.fieldname] = ['Int', 'Currency', 'Float', 'Check'].includes(f.fieldtype)
        ? Number(f.default)
        : String(f.default);
    } else if (f.fieldtype === 'Check') {
      doc[f.fieldname] = 0;
    } else {
      doc[f.fieldname] = null;
    }
  }
  if (dt.name === 'Global Defaults') {
    doc.default_company ??= links.Company[0];
    doc.country ??= 'India';
    doc.default_currency ??= 'INR';
    doc.default_distance_unit ??= 'Km';
  }
  return doc;
}

export async function getUserDoc(name = 'Administrator') {
  const { rows } = await db.query("SELECT data FROM docs WHERE doctype='User' AND name=$1", [name]);
  if (rows.length) return { enabled: 1, user_type: 'System User', ...rows[0].data };
  if (name === 'Administrator') return defaultUserDoc();
  throw new Problem(`User ${name} not found`, 404, 'DoesNotExistError');
}

export async function ensureDefaultCompany() {
  const { rows } = await db.query("SELECT name FROM docs WHERE doctype='Company' LIMIT 1");
  if (rows.length) return;
  const companyName = process.env.COMPANY_NAME || 'Demo Transport';
  const abbr = companyName
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 5) || 'DT';
  const stamp = now();
  const doc = {
    doctype: 'Company',
    name: companyName,
    company_name: companyName,
    abbr,
    default_currency: 'INR',
    country: 'India',
    domain: 'Services',
    is_group: 0,
    enable_perpetual_inventory: 1,
    valuation_method: 'FIFO',
    docstatus: 0,
    idx: 0,
    owner: 'Administrator',
    creation: stamp,
    modified: stamp,
    modified_by: 'Administrator',
  };
  await db.query(
    'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT (doctype,name) DO NOTHING',
    ['Company', companyName, doc],
  );
}

export async function getCompanyNames() {
  await ensureDefaultCompany();
  const { rows } = await db.query("SELECT name FROM docs WHERE doctype='Company' ORDER BY name ASC");
  return rows.map((r) => r.name);
}

export async function getSystemSettings() {
  const dt = def('System Settings');
  const { rows } = await db.query("SELECT data FROM docs WHERE doctype='System Settings' AND name='System Settings'");
  return { ...singleDefaults(dt), ...(rows[0]?.data || {}) };
}

export async function getAssetNames() {
  const { rows } = await db.query("SELECT name, data->>'asset_name' AS asset_name FROM docs WHERE doctype='Asset' ORDER BY name DESC");
  return rows.map((r) => ({ value: r.name, description: r.asset_name || '' }));
}

export async function getAssetStats() {
  const { rows } = await db.query("SELECT data FROM docs WHERE doctype='Asset'");
  const assets = rows.map((r) => r.data);
  const year = String(new Date().getFullYear());
  const totalAssets = assets.length;
  const newThisYear = assets.filter((a) => String(a.purchase_date || a.creation || '').startsWith(year)).length;
  const totalValue = assets.reduce((s, a) => s + Number(a.value_after_depreciation ?? a.gross_purchase_amount ?? 0), 0);

  const byCategory = {};
  const byLocation = {};
  for (const a of assets) {
    const val = Number(a.value_after_depreciation ?? a.gross_purchase_amount ?? 0);
    const cat = a.asset_category || 'Uncategorized';
    const loc = a.location || 'Unassigned';
    byCategory[cat] = (byCategory[cat] || 0) + val;
    byLocation[loc] = (byLocation[loc] || 0) + val;
  }
  return { totalAssets, newThisYear, totalValue, byCategory, byLocation, assets };
}

export async function getAssetsWorkspaceData() {
  const { rows } = await db.query('SELECT doctype, COUNT(*)::int AS cnt FROM docs GROUP BY doctype');
  const counts = Object.fromEntries(rows.map((r) => [r.doctype, r.cnt]));
  return {
    charts: { items: [] },
    shortcuts: {
      items: [
        { label: 'Asset', link_to: 'Asset', type: 'DocType', color: 'Blue', stats_filter: '[]', count: counts.Asset || 0 },
        { label: 'Asset Movement', link_to: 'Asset Movement', type: 'DocType', color: 'Orange', stats_filter: '[]', count: counts['Asset Movement'] || 0 },
        { label: 'Asset Depreciation Schedule', link_to: 'Asset Depreciation Schedule', type: 'DocType', color: 'Green', stats_filter: '[]', count: counts['Asset Depreciation Schedule'] || 0 },
        { label: 'Asset Dashboard', link_to: 'Asset', type: 'Dashboard', color: 'Blue' },
        { label: 'Reports', link_to: 'Report', type: 'DocType', color: 'Grey' },
      ],
    },
    cards: {
      items: [
        { label: 'Assets', links: [
          { type: 'Link', link_type: 'DocType', link_to: 'Asset', label: 'Asset', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Asset Depreciation Schedule', label: 'Asset Depreciation Schedule', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Asset Movement', label: 'Asset Movement', on_click: null, is_query_report: 0 },
        ] },
        { label: 'Reports', links: [
          { type: 'Link', link_type: 'Dashboard', link_to: 'Asset', label: 'Asset Dashboard', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Report', label: 'Report List', on_click: null, is_query_report: 0 },
        ] },
      ],
    },
    onboardings: { items: [] },
    quick_lists: { items: [] },
    number_cards: { items: [] },
    custom_blocks: { items: [] },
  };
}

export async function getFullHomeSummary() {
  const cached = await cacheGet('home:summary');
  if (cached) return cached;
  await ensureDefaultCompany();
  const { rows } = await db.query('SELECT doctype, name, data FROM docs');
  const byType = (dt) => rows.filter((r) => r.doctype === dt).map((r) => r.data);

  const vehicles = byType('Vehicle');
  const drivers = byType('Driver');
  const trips = byType('Delivery Trip');
  const shipments = byType('Shipment');
  const notes = byType('Delivery Note');
  const customers = byType('Customer');
  const suppliers = byType('Supplier');
  const companies = byType('Company');
  const assets = byType('Asset');
  const users = byType('User');
  const userDoc = await getUserDoc();

  const sum = (arr, k) => arr.reduce((a, x) => a + Number(x[k] || 0), 0);

  const summary = {
    greetingName: userDoc.first_name || 'Administrator',
    counts: {
      vehicles: vehicles.length,
      drivers: drivers.length,
      activeDrivers: drivers.filter((d) => d.status === 'Active').length,
      trips: trips.length,
      activeTrips: trips.filter((t) => ['Scheduled', 'In Transit'].includes(t.status)).length,
      completedTrips: trips.filter((t) => t.status === 'Completed').length,
      shipments: shipments.length,
      openShipments: shipments.filter((s) => ['Draft', 'Submitted', 'Booked'].includes(s.status)).length,
      deliveryNotes: notes.length,
      pendingNotes: notes.filter((n) => ['Draft', 'To Bill'].includes(n.status)).length,
      customers: customers.length,
      suppliers: suppliers.length,
      assets: assets.length,
      companies: companies.length,
      users: Math.max(1, users.length),
      errorLogs: 0,
      failedJobs: 0,
    },
    financials: {
      freightTotal: sum(trips, 'freight_amount'),
      fuelTotal: sum(trips, 'fuel_cost'),
      shipmentValue: sum(shipments, 'shipment_amount'),
      deliveryNoteValue: sum(notes, 'grand_total'),
      assetValue: sum(assets, 'value_after_depreciation'),
    },
    recentTrips: trips
      .sort((a, b) => String(b.modified || '').localeCompare(String(a.modified || '')))
      .slice(0, 5)
      .map((t) => ({ name: t.name, vehicle: t.vehicle, customer: t.customer, status: t.status, freight_amount: Number(t.freight_amount || 0), fuel_cost: Number(t.fuel_cost || 0) })),
    recentShipments: shipments
      .sort((a, b) => String(b.modified || '').localeCompare(String(a.modified || '')))
      .slice(0, 5)
      .map((s) => ({ name: s.name, awb_number: s.awb_number, customer: s.delivery_customer, status: s.status, amount: Number(s.shipment_amount || 0) })),
    company: companies[0]?.company_name || process.env.COMPANY_NAME || 'Demo Transport',
    onboarding: [
      { id: 'company', label: 'Company', sub: 'Verify your transport company profile', cta: 'Open Company', route: '/desk/company', done: companies.length > 0 },
      { id: 'vehicles', label: 'Vehicles', sub: 'Add trucks and fleet vehicles', cta: 'Open Vehicles', route: '/desk/vehicle', done: vehicles.length > 0 },
      { id: 'drivers', label: 'Drivers', sub: 'Register drivers and licenses', cta: 'Open Drivers', route: '/desk/driver', done: drivers.length > 0 },
      { id: 'customers', label: 'Customers', sub: 'Add shippers and consignees', cta: 'Open Customers', route: '/desk/customer', done: customers.length > 0 },
      { id: 'trips', label: 'Delivery Trips', sub: 'Schedule and dispatch your first trip', cta: 'Open Trips', route: '/desk/delivery-trip', done: trips.length > 0 },
      { id: 'shipments', label: 'Shipments', sub: 'Track LR and consignment bookings', cta: 'Open Shipments', route: '/desk/shipment', done: shipments.length > 0 },
      { id: 'settings', label: 'Global Defaults', sub: 'Confirm currency, country and distance unit', cta: 'Open Defaults', route: '/desk/global-defaults', done: rows.some((r) => r.doctype === 'Global Defaults') },
    ],
  };
  await cacheSet('home:summary', summary, 60);
  return summary;
}

export async function getHomeWorkspaceData() {
  await ensureDefaultCompany();
  const { rows } = await db.query('SELECT doctype, COUNT(*)::int AS cnt FROM docs GROUP BY doctype');
  const counts = Object.fromEntries(rows.map((r) => [r.doctype, r.cnt]));
  const userCount = Math.max(1, counts.User || 0);
  return {
    charts: {
      items: [
        { chart_name: 'Profit and Loss', label: 'Profit and Loss' },
        { chart_name: 'Bank Balance', label: 'Bank Balance' },
      ],
    },
    shortcuts: {
      items: [
        { label: 'New Vehicle', link_to: 'Vehicle', type: 'DocType', doc_view: 'New', color: 'Blue' },
        { label: 'New Driver', link_to: 'Driver', type: 'DocType', doc_view: 'New', color: 'Green' },
        { label: 'New Delivery Trip', link_to: 'Delivery Trip', type: 'DocType', doc_view: 'New', color: 'Orange' },
        { label: 'New Shipment', link_to: 'Shipment', type: 'DocType', doc_view: 'New', color: 'Blue' },
        { label: 'New Delivery Note', link_to: 'Delivery Note', type: 'DocType', doc_view: 'New', color: 'Green' },
        { label: 'New Customer', link_to: 'Customer', type: 'DocType', doc_view: 'New', color: 'Grey' },
        { label: 'Vehicle', link_to: 'Vehicle', type: 'DocType', color: 'Blue', stats_filter: '[]', count: counts.Vehicle || 0 },
        { label: 'Driver', link_to: 'Driver', type: 'DocType', color: 'Green', stats_filter: '[]', count: counts.Driver || 0 },
        { label: 'Delivery Trip', link_to: 'Delivery Trip', type: 'DocType', color: 'Orange', stats_filter: '[]', count: counts['Delivery Trip'] || 0 },
        { label: 'Shipment', link_to: 'Shipment', type: 'DocType', color: 'Blue', stats_filter: '[]', count: counts.Shipment || 0 },
        { label: 'Delivery Note', link_to: 'Delivery Note', type: 'DocType', color: 'Green', stats_filter: '[]', count: counts['Delivery Note'] || 0 },
        { label: 'Customer', link_to: 'Customer', type: 'DocType', color: 'Grey', stats_filter: '[]', count: counts.Customer || 0 },
        { label: 'Supplier', link_to: 'Supplier', type: 'DocType', color: 'Grey', stats_filter: '[]', count: counts.Supplier || 0 },
        { label: 'Asset', link_to: 'Asset', type: 'DocType', color: 'Blue', stats_filter: '[]', count: counts.Asset || 0 },
      ],
    },
    cards: {
      items: [
        { label: 'Fleet & Dispatch', links: [
          { type: 'Link', link_type: 'DocType', link_to: 'Vehicle', label: 'Vehicle', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Driver', label: 'Driver', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Delivery Trip', label: 'Delivery Trip', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Shipment', label: 'Shipment', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Delivery Note', label: 'Delivery Note', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Delivery Settings', label: 'Delivery Settings', on_click: null, is_query_report: 0 },
        ] },
        { label: 'Parties & Assets', links: [
          { type: 'Link', link_type: 'DocType', link_to: 'Customer', label: 'Customer', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Supplier', label: 'Supplier', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Address', label: 'Address', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Asset', label: 'Asset', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Asset Movement', label: 'Asset Movement', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'Dashboard', link_to: 'Asset', label: 'Asset Dashboard', on_click: null, is_query_report: 0 },
        ] },
        { label: 'Setup & Settings', links: [
          { type: 'Link', link_type: 'DocType', link_to: 'Company', label: 'Company', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'User', label: `Users (${userCount})`, on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Role', label: 'Role', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Country', label: 'Country', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Currency', label: 'Currency', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'UOM', label: 'UOM', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'System Settings', label: 'System Settings', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Global Defaults', label: 'Global Defaults', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'DocType', link_to: 'Print Settings', label: 'Print Settings', on_click: null, is_query_report: 0 },
          { type: 'Link', link_type: 'Dashboard', link_to: 'Accounts', label: 'Accounts Dashboard', on_click: null, is_query_report: 0 },
        ] },
      ],
    },
    onboardings: { items: [] },
    quick_lists: {
      items: [
        { label: 'Overdue Sales Invoices', document_type: 'Sales Invoice', quick_list_filter: '[["Sales Invoice","status","in",["Unpaid","Partly Paid","Overdue"]]]' },
        { label: 'Open ToDos', document_type: 'ToDo', quick_list_filter: '[["ToDo","status","=","Open"]]' },
      ],
    },
    number_cards: {
      items: Object.keys(homeCards).map((name) => ({ number_card_name: name, label: name })),
    },
    custom_blocks: { items: [] },
  };
}

export async function getSystemHealthReport() {
  const start = Date.now();
  await db.query('SELECT 1');
  const latency = Date.now() - start;
  const { rows } = await db.query('SELECT doctype, COUNT(*)::int AS cnt FROM docs GROUP BY doctype ORDER BY doctype');
  const totalDocs = rows.reduce((s, r) => s + r.cnt, 0);
  const byDt = Object.fromEntries(rows.map((r) => [r.doctype, r.cnt]));
  const mem = process.memoryUsage();
  const cacheInfo = await getCacheStatus();
  const stamp = now();
  return {
    doctype: 'System Health Report',
    name: 'System Health Report',
    docstatus: 0,
    idx: 0,
    owner: 'Administrator',
    creation: stamp,
    modified: stamp,
    modified_by: 'Administrator',
    node_version: process.version,
    platform: `${process.platform} (${process.arch})`,
    uptime_seconds: Math.round(process.uptime()),
    memory_rss_mb: Number((mem.rss / 1048576).toFixed(1)),
    heap_used_mb: Number((mem.heapUsed / 1048576).toFixed(1)),
    server_time: new Date().toISOString(),
    db_status: `Connected (Neon PostgreSQL) | Cache: ${cacheInfo.mode}${cacheInfo.latencyMs !== null ? ` (${cacheInfo.latencyMs}ms)` : ''}`,
    db_latency_ms: latency,
    total_documents: totalDocs,
    active_users: Math.max(1, byDt.User || 0),
    total_vehicles: byDt.Vehicle || 0,
    module_summary: rows.map((r) => `${r.doctype}: ${r.cnt}`).join('\n'),
  };
}

const SEED_ACCOUNTS = [
  { account_name: 'Freight Revenue - DT', company: 'Demo Transport', root_type: 'Income', is_group: 0 },
  { account_name: 'Fuel Expense - DT', company: 'Demo Transport', root_type: 'Expense', is_group: 0 },
  { account_name: 'Maintenance Expense - DT', company: 'Demo Transport', root_type: 'Expense', is_group: 0 },
  { account_name: 'HDFC Bank - DT', company: 'Demo Transport', root_type: 'Asset', is_group: 0 },
  { account_name: 'Debtors - DT', company: 'Demo Transport', root_type: 'Asset', is_group: 0 },
  { account_name: 'Creditors - DT', company: 'Demo Transport', root_type: 'Liability', is_group: 0 },
];

const ALL_REF_SEEDS = [
  'Country', 'Currency', 'UOM', 'Role', 'Branch', 'Department', 'Designation',
  'Letter Head', 'Telephony Call Type', 'Mode of Payment', 'Fiscal Year',
  'Asset Category', 'Location', 'Territory', 'Customer Group', 'Item', 'Warehouse', 'Language', 'Account',
];

const ALL_DYNAMIC_LINKS = [
  'Company', 'Vehicle', 'Driver', 'Asset', 'Country', 'Currency', 'UOM', 'Role', 'User',
  'Customer', 'Supplier', 'Address', 'Delivery Note', 'Branch', 'Department', 'Designation',
  'Letter Head', 'Print Format', 'Email Template', 'Email Domain', 'Code List', 'Telephony Call Type',
  'Mode of Payment', 'Fiscal Year', 'Asset Category', 'Location', 'Territory',
  'Customer Group', 'Supplier Group', 'Price List', 'Cost Center', 'Item Group', 'Brand',
  'Item', 'Warehouse', 'Bank Account', 'Contact', 'Employee', 'Language',
  'Module Def', 'DocType', 'Account', 'GL Entry', 'Price List',
];

export async function getAccountsStats() {
  const cached = await cacheGet('accounts:stats');
  if (cached) return cached;
  const { rows } = await db.query("SELECT doctype, data FROM docs");
  const by = (dt) => rows.filter((r) => r.doctype === dt).map((r) => r.data);
  const si = by('Sales Invoice');
  const pi = by('Purchase Invoice');
  const pe = by('Payment Entry');
  const so = by('Sales Order');
  const po = by('Purchase Order');
  const bins = by('Bin');
  const banks = by('Bank Account');
  const sum = (arr, k) => arr.reduce((a, x) => a + Number(x[k] || 0), 0);

  const outgoingBills = sum(si.filter((x) => x.status !== 'Cancelled'), 'grand_total');
  const incomingBills = sum(pi.filter((x) => x.status !== 'Cancelled'), 'grand_total');
  const incomingPay = sum(pe.filter((x) => x.payment_type === 'Receive' && x.status !== 'Cancelled'), 'base_received_amount');
  const outgoingPay = sum(pe.filter((x) => x.payment_type === 'Pay' && x.status !== 'Cancelled'), 'base_paid_amount');
  const arOutstanding = sum(si.filter((x) => x.status !== 'Cancelled'), 'outstanding_amount');
  const apOutstanding = sum(pi.filter((x) => x.status !== 'Cancelled'), 'outstanding_amount');
  const bankBase = sum(banks, 'opening_balance');

  const monthly = (docs, field) => {
    const out = {};
    for (const d of docs) {
      const m = String(d.posting_date || '').slice(0, 7) || '2026-12';
      out[m] = (out[m] || 0) + Number(d[field] || 0);
    }
    const keys = Object.keys(out).sort();
    return keys.length ? { labels: keys, values: keys.map((k) => out[k]) } : { labels: ['2026-10', '2026-11', '2026-12'], values: [0, 0, 0] };
  };

  const result = {
    outgoingBills,
    incomingBills,
    incomingPay,
    outgoingPay,
    arOutstanding,
    apOutstanding,
    ordersToDeliver: so.filter((x) => ['To Deliver and Bill', 'To Deliver'].includes(x.status)).length,
    ordersToBill: so.filter((x) => ['To Deliver and Bill', 'To Bill'].includes(x.status)).length,
    purchasesToReceive: po.filter((x) => ['To Receive and Bill', 'To Receive'].includes(x.status)).length,
    purchasesToBill: po.filter((x) => ['To Receive and Bill', 'To Bill'].includes(x.status)).length,
    customers: by('Customer').length,
    suppliers: by('Supplier').length,
    items: by('Item').length,
    stockValue: sum(bins, 'stock_value'),
    users: Math.max(1, by('User').length),
    errorLogs: by('Error Log').length,
    failedJobs: by('Scheduled Job Log').filter((x) => x.status === 'Failed').length,
    bankBalance: bankBase + incomingPay - outgoingPay,
    outgoingSeries: monthly(si.filter((x) => x.status !== 'Cancelled'), 'grand_total'),
    incomingSeries: monthly(pi.filter((x) => x.status !== 'Cancelled'), 'grand_total'),
  };
  await cacheSet('accounts:stats', result, 60);
  return result;
}

export async function ensureReferenceSeeds(doctype) {
  const seedMap = {
    Country: [SEED_COUNTRIES, 'country_name'],
    Currency: [SEED_CURRENCIES, 'currency_name'],
    UOM: [SEED_UOMS, 'uom_name'],
    Role: [SEED_ROLES, 'role_name'],
    Branch: [SEED_BRANCHES, 'branch'],
    Department: [SEED_DEPARTMENTS, 'department_name'],
    Designation: [SEED_DESIGNATIONS, 'designation_name'],
    'Letter Head': [SEED_LETTER_HEADS, 'letter_head_name'],
    'Telephony Call Type': [SEED_CALL_TYPES, 'name1'],
    'Mode of Payment': [SEED_MODES_OF_PAYMENT, 'mode_of_payment'],
    'Fiscal Year': [SEED_FISCAL_YEARS, 'year'],
    'Asset Category': [SEED_ASSET_CATEGORIES, 'asset_category_name'],
    Location: [SEED_LOCATIONS, 'location_name'],
    Territory: [SEED_TERRITORIES, 'territory_name'],
    'Customer Group': [SEED_CUSTOMER_GROUPS, 'customer_group_name'],
    Item: [SEED_ITEMS, 'item_code'],
    Warehouse: [SEED_WAREHOUSES, 'warehouse_name'],
    Language: [Object.entries(languageNames).map(([code, nm]) => ({ language_code: code, language_name: nm, enabled: 1 })), 'language_code'],
    Account: [SEED_ACCOUNTS, 'account_name'],
  };
  if (!seedMap[doctype]) return;
  const [rows, key] = seedMap[doctype];
  const existing = await db.query('SELECT COUNT(*)::int AS cnt FROM docs WHERE doctype=$1', [doctype]);
  if (existing.rows[0].cnt > 0) return;
  const stamp = now();
  for (const r of rows) {
    const name = r[key];
    await db.query(
      'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT (doctype,name) DO NOTHING',
      [doctype, name, { doctype, name, docstatus: 0, idx: 0, owner: 'Administrator', creation: stamp, modified: stamp, modified_by: 'Administrator', ...r }],
    );
  }
}

export async function getDynamicLinks(doctype) {
  if (ALL_REF_SEEDS.includes(doctype)) {
    await ensureReferenceSeeds(doctype);
  }
  if (doctype === 'Company') await ensureDefaultCompany();
  if (doctype === 'DocType') {
    const names = Object.keys(meta).sort();
    return names;
  }
  if (doctype === 'Module Def') {
    return [...new Set(Object.values(meta).map((m) => m.docs?.[0]?.module).filter(Boolean))].sort();
  }
  if (ALL_DYNAMIC_LINKS.includes(doctype) || ['Sales Invoice', 'Purchase Invoice', 'Payment Entry', 'Journal Entry', 'Delivery Trip'].includes(doctype)) {
    const { rows } = await db.query('SELECT name FROM docs WHERE doctype=$1 ORDER BY name ASC', [doctype]);
    if (doctype === 'User' && !rows.some((r) => r.name === 'Administrator')) return ['Administrator', ...rows.map((r) => r.name)];
    if (doctype === 'Print Format' && rows.length === 0) return ['Standard'];
    return rows.map((r) => r.name);
  }
  return Object.hasOwn(links, doctype) ? links[doctype] : [];
}

export async function updateUserFields(patch) {
  const current = await getUserDoc();
  const next = { ...current, ...patch, doctype: 'User', name: 'Administrator', modified: now() };
  next.full_name = [next.first_name, next.middle_name, next.last_name].filter(Boolean).join(' ').trim() || 'Administrator';
  await db.query(
    'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT (doctype,name) DO UPDATE SET data=EXCLUDED.data',
    ['User', 'Administrator', next],
  );
  return next;
}

export async function getUserSettings(doctype) {
  const { rows } = await db.query("SELECT data FROM docs WHERE doctype='User Settings' AND name=$1", [doctype]);
  return rows[0]?.data || {};
}

export async function saveUserSettings(doctype, settings) {
  const data = settings && typeof settings === 'object' ? settings : {};
  await db.query(
    'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT (doctype,name) DO UPDATE SET data=EXCLUDED.data',
    ['User Settings', doctype, data],
  );
  return data;
}

export async function getDashboardSettings(user = 'Administrator') {
  const { rows } = await db.query("SELECT data FROM docs WHERE doctype='Dashboard Settings' AND name=$1", [user]);
  if (rows.length) return rows[0].data;
  const doc = { doctype: 'Dashboard Settings', name: user, user, chart_config: '{}' };
  await db.query(
    'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT (doctype,name) DO NOTHING',
    ['Dashboard Settings', user, doc],
  );
  return doc;
}

export async function saveChartConfig(user, chartName, config, reset = 0) {
  const doc = await getDashboardSettings(user);
  let parsed = {};
  try { parsed = JSON.parse(doc.chart_config || '{}'); } catch { parsed = {}; }
  if (Number(reset)) delete parsed[chartName];
  else parsed[chartName] = config;
  doc.chart_config = JSON.stringify(parsed);
  await db.query(
    'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT (doctype,name) DO UPDATE SET data=EXCLUDED.data',
    ['Dashboard Settings', user, doc],
  );
  return doc;
}

export async function get(doctype, name) {
  if (doctype === 'System Health Report') {
    return getSystemHealthReport();
  }
  if (doctype === 'User' && (name === 'Administrator' || !name)) {
    return getUserDoc();
  }
  if (doctype === 'Dashboard') {
    const d = accountsDashboard.dashboards[name];
    if (d) return d;
  }
  if (doctype === 'Number Card') {
    const c = accountsDashboard.numberCards[name];
    if (c) return c;
  }
  if (doctype === 'Dashboard Chart') {
    const ch = accountsDashboard.dashboardCharts[name];
    if (ch) return ch;
  }
  if (doctype === 'Report') {
    const std = STANDARD_REPORTS.find((r) => r.name === name);
    if (std) {
      const stamp = now();
      return { doctype: 'Report', docstatus: 0, idx: 0, owner: 'Administrator', creation: stamp, modified: stamp, modified_by: 'Administrator', ...std };
    }
  }
  if (doctype === 'Dashboard Settings') {
    return getDashboardSettings(name || 'Administrator');
  }
  if (doctype === 'Language') {
    const code = name || 'en';
    return { doctype: 'Language', name: code, language_code: code, language_name: languageNames[code] || code };
  }

  if (ALL_REF_SEEDS.includes(doctype)) {
    await ensureReferenceSeeds(doctype);
  }
  const dt = known(doctype);
  const docName = dt.issingle ? doctype : name;
  const { rows } = await db.query('SELECT data FROM docs WHERE doctype=$1 AND name=$2', [doctype, docName]);
  if (!rows.length) {
    if (dt.issingle) return singleDefaults(dt);
    throw new Problem(`${doctype} ${name} not found`, 404, 'DoesNotExistError');
  }
  return rows[0].data;
}

export async function getSingleValue(doctype, field) {
  if (!isSingle(doctype)) throw new Problem(`${doctype} is not a Single DocType`, 400);
  const doc = await get(doctype, doctype);
  return doc[field] ?? null;
}

export async function save(input) {
  const dt = known(input.doctype);
  if (dt.name === 'GL Entry') throw new Problem('Ledger entries are created by submitting documents');
  // Money documents have their own rules (see vouchers.js).
  if (['Sales Invoice', 'Purchase Invoice', 'Payment Entry', 'Journal Entry', 'Delivery Trip'].includes(dt.name)) {
    const { saveVoucher } = await import('./vouchers.js');
    return saveVoucher(input);
  }
  if (dt.name === 'User' && input.name === 'Administrator' && !input.__islocal) {
    const patch = {};
    for (const f of dt.fields) {
      if (!SKIP.includes(f.fieldtype) && Object.hasOwn(input, f.fieldname)) {
        patch[f.fieldname] = isTable(f) ? cleanRows(dt.name, f, input[f.fieldname]) : clean(f, input[f.fieldname]);
      }
    }
    return updateUserFields(patch);
  }

  const isNew = dt.issingle ? false : Boolean(input.__islocal);
  const old = dt.issingle
    ? (await db.query('SELECT data FROM docs WHERE doctype=$1 AND name=$2', [dt.name, dt.name])).rows[0]?.data ?? null
    : (isNew ? null : await get(dt.name, input.name));
  const data = cleanDoc(dt, input);

  let name = dt.issingle ? dt.name : old?.name;
  if (isNew && dt.name === 'Vehicle') name = data.license_plate.trim();
  if (isNew && dt.name === 'Company') name = data.company_name.trim();
  if (isNew && dt.name === 'Country') name = data.country_name.trim();
  if (isNew && dt.name === 'Currency') name = data.currency_name.trim();
  if (isNew && dt.name === 'UOM') name = data.uom_name.trim();
  if (isNew && dt.name === 'Role') name = data.role_name.trim();
  if (isNew && dt.name === 'Customer') name = data.customer_name.trim();
  if (isNew && dt.name === 'Supplier') name = data.supplier_name.trim();
  if (isNew && dt.name === 'Address') name = data.address_title.trim();
  if (isNew && dt.name === 'User') {
    name = String(data.email || '').trim().toLowerCase();
    data.email = name;
    data.full_name = [data.first_name, data.middle_name, data.last_name].filter(Boolean).join(' ').trim() || name;
    data.enabled = data.enabled ?? 1;
    data.user_type = data.user_type || 'System User';
  }
  if (old && dt.name === 'User') {
    data.full_name = [data.first_name, data.middle_name, data.last_name].filter(Boolean).join(' ').trim() || old.full_name;
  }
  if (isNew && dt.name === 'Driver') {
    const { rows } = await db.query("SELECT nextval('driver_no') AS n");
    name = `HR-DRI-${now().slice(0, 4)}-${String(rows[0].n).padStart(5, '0')}`;
  }
  if (isNew && ['Asset', 'Asset Depreciation Schedule', 'Asset Movement', 'Delivery Trip', 'Delivery Note', 'Shipment'].includes(dt.name)) {
    const prefixMap = {
      Asset: 'ACC-ASS',
      'Asset Depreciation Schedule': 'ACC-ADS',
      'Asset Movement': 'ACC-ASM',
      'Delivery Trip': 'MAT-DT',
      'Delivery Note': 'MAT-DN',
      Shipment: 'SHIPMENT',
    };
    const { rows } = await db.query("SELECT COUNT(*)::int AS cnt FROM docs WHERE doctype=$1", [dt.name]);
    let seq = rows[0].cnt + 1;
    const makeId = (n) => dt.name === 'Shipment'
      ? `SHIPMENT-${String(n).padStart(5, '0')}`
      : `${prefixMap[dt.name]}-${now().slice(0, 4)}-${String(n).padStart(5, '0')}`;
    name = makeId(seq);
    while ((await db.query('SELECT 1 FROM docs WHERE doctype=$1 AND name=$2', [dt.name, name])).rowCount) {
      seq += 1;
      name = makeId(seq);
    }
  }
  if (dt.name === 'Asset') {
    const gross = Number(data.gross_purchase_amount || 0);
    const accum = Number(data.opening_accumulated_depreciation || 0);
    if (data.value_after_depreciation === null || data.value_after_depreciation === undefined || data.value_after_depreciation === 0) {
      data.value_after_depreciation = Math.max(0, gross - accum);
    }
  }
  if (isNew && dt.name === 'Report') name = String(data.report_name || '').trim();
  // Generic fallback naming for any ported Setup / HP DocType (supports .YYYY.- and .#####)
  if (isNew && !name) {
    if (typeof dt.autoname === 'string' && dt.autoname.startsWith('field:')) {
      const fn = dt.autoname.slice(6);
      name = String(data[fn] || input[fn] || '').trim();
    } else if (typeof dt.autoname === 'string' && dt.autoname.includes('.YYYY.-')) {
      const prefix = `${dt.autoname.split('.')[0].replace(/-+$/, '')}-${now().slice(0, 4)}-`;
      const { rows } = await db.query('SELECT COUNT(*)::int AS cnt FROM docs WHERE doctype=$1', [dt.name]);
      let seq = rows[0].cnt + 1;
      name = `${prefix}${String(seq).padStart(5, '0')}`;
      while ((await db.query('SELECT 1 FROM docs WHERE doctype=$1 AND name=$2', [dt.name, name])).rowCount) {
        seq += 1;
        name = `${prefix}${String(seq).padStart(5, '0')}`;
      }
    } else if (typeof dt.autoname === 'string' && dt.autoname.includes('.#####')) {
      const prefix = dt.autoname.split('.')[0];
      const { rows } = await db.query('SELECT COUNT(*)::int AS cnt FROM docs WHERE doctype=$1', [dt.name]);
      let seq = rows[0].cnt + 1;
      name = `${prefix}${String(seq).padStart(5, '0')}`;
      while ((await db.query('SELECT 1 FROM docs WHERE doctype=$1 AND name=$2', [dt.name, name])).rowCount) {
        seq += 1;
        name = `${prefix}${String(seq).padStart(5, '0')}`;
      }
    } else {
      name = String(input.name || `${dt.name}-${Date.now()}`).trim();
    }
  }
  if (old && dt.name === 'Vehicle' && data.license_plate !== old.license_plate) {
    throw new Problem('License Plate cannot be changed');
  }
  if (old && dt.name === 'Company' && data.company_name !== old.company_name) {
    throw new Problem('Company Name cannot be changed');
  }
  const stamp = now();
  const doc = {
    ...data, doctype: dt.name, name, docstatus: 0, idx: 0,
    _liked_by: old?._liked_by ?? '[]',
    owner: old?.owner ?? 'Administrator', creation: old?.creation ?? stamp,
    modified: stamp, modified_by: 'Administrator',
  };
  if (dt.issingle) {
    await db.query(
      'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT (doctype,name) DO UPDATE SET data=EXCLUDED.data',
      [dt.name, name, doc]);
    return doc;
  }
  const result = old
    ? await db.query(
        "UPDATE docs SET data=$3 WHERE doctype=$1 AND name=$2 AND data->>'modified'=$4",
        [dt.name, name, doc, input.modified])
    : await db.query(
        'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
        [dt.name, name, doc]);
  if (!result.rowCount) {
    throw old
      ? new Problem('This record changed after you opened it. Refresh and try again.', 417, 'TimestampMismatchError')
      : new Problem(`${dt.name} ${name} already exists`, 409, 'DuplicateEntryError');
  }
  await cacheInvalidate(['home:', 'accounts:', 'assets:', `list:${dt.name}`]);
  return doc;
}

export async function toggleLike(doctype, name, add, user = 'Administrator') {
  const { rows } = await db.query('SELECT data FROM docs WHERE doctype=$1 AND name=$2', [doctype, name]);
  if (!rows.length) return [];
  const doc = rows[0].data;
  let liked = [];
  try { liked = doc._liked_by ? JSON.parse(doc._liked_by) : []; } catch { liked = []; }
  const set = new Set(Array.isArray(liked) ? liked : []);
  if (String(add).toLowerCase() === 'yes' || add === true || add === '1') set.add(user);
  else set.delete(user);
  doc._liked_by = JSON.stringify([...set]);
  await db.query('UPDATE docs SET data=$3 WHERE doctype=$1 AND name=$2', [doctype, name, doc]);
  await cacheInvalidate([`list:${doctype}`]);
  return [...set];
}

export const remove = async (doctype, names) => {
  known(doctype);
  if (doctype === 'GL Entry') throw new Problem('Ledger entries cannot be deleted');
  const done = await db.query(
    "SELECT name FROM docs WHERE doctype=$1 AND name = ANY($2) AND data->>'docstatus' IN ('1','2')", [doctype, names]);
  if (done.rowCount) throw new Problem(`Submitted or cancelled documents cannot be deleted: ${done.rows[0].name}`);
  if (doctype === 'User' && names.includes('Administrator')) {
    throw new Problem('Administrator cannot be deleted');
  }
  await db.query('DELETE FROM docs WHERE doctype=$1 AND name = ANY($2)', [doctype, names]);
  await cacheInvalidate(['home:', 'accounts:', 'assets:', `list:${doctype}`]);
};

const column = (s) => String(s).replace(/`/g, '').split('.').pop().split(' ')[0];

function matches(doc, [field, op, value]) {
  const have = doc[column(field)] ?? '';
  const o = String(op).toLowerCase();
  if (o === 'like' || o === 'not like') {
    const hit = String(have).toLowerCase().includes(String(value).replace(/%/g, '').toLowerCase());
    return o === 'like' ? hit : !hit;
  }
  if (o === 'in' || o === 'not in') {
    const hit = [].concat(value).map(String).includes(String(have));
    return o === 'in' ? hit : !hit;
  }
  if (o === 'is') return value === 'set' ? have !== '' : have === '';
  const [a, b] = typeof have === 'number' ? [have, Number(value)] : [String(have), String(value)];
  const ops = { '=': a === b, '!=': a !== b, '>': a > b, '<': a < b, '>=': a >= b, '<=': a <= b };
  if (!(o in ops)) throw new Problem(`Filter "${op}" is not ported to Node yet`);
  return ops[o];
}

// Fleet-sized tables: filtering in memory keeps user input out of SQL.
export async function list(doctype, { filters = [], orderBy = 'modified desc' } = {}) {
  if (doctype === 'Company') await ensureDefaultCompany();
  if (ALL_REF_SEEDS.includes(doctype)) {
    await ensureReferenceSeeds(doctype);
  }
  known(doctype);
  const { rows } = await db.query('SELECT data FROM docs WHERE doctype=$1', [doctype]);
  let docs = rows.map((r) => r.data);
  if (doctype === 'User' && !docs.some((d) => d.name === 'Administrator')) {
    docs.unshift(defaultUserDoc());
  }
  if (doctype === 'Report') {
    const stamp = now();
    const existing = new Set(docs.map((d) => d.name));
    for (const r of STANDARD_REPORTS) {
      if (!existing.has(r.name)) {
        docs.push({ doctype: 'Report', docstatus: 0, idx: 0, owner: 'Administrator', creation: stamp, modified: stamp, modified_by: 'Administrator', ...r });
      }
    }
  }
  const conditions = filters.map((f) => (f.length >= 4 ? f.slice(1) : f));
  const [key, direction] = String(orderBy).split(',')[0].replace(/`/g, '').split('.').pop().split(' ');
  const sign = direction?.toLowerCase() === 'asc' ? 1 : -1;
  return docs
    .filter((d) => conditions.every((c) => matches(d, c)))
    .sort((a, b) => sign * String(a[key] ?? '').localeCompare(String(b[key] ?? ''), 'en', { numeric: true }));
}

export { column };
