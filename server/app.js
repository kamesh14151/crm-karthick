// Answers the requests ERPNext's own screens make.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { db, init } from './db.js';
import { cacheFlush, getCacheStatus } from './cache.js';
import { login, loggedIn } from './auth.js';
import {
  docinfo,
  meta,
  links,
  known,
  get,
  getSingleValue,
  getCompanyNames,
  getDynamicLinks,
  getAssetNames,
  getAssetStats,
  getAssetsWorkspaceData,
  getFullHomeSummary,
  getAccountsStats,
  getSystemSettings,
  getHomeWorkspaceData,
  getUserDoc,
  updateUserFields,
  getUserSettings,
  saveUserSettings,
  getDashboardSettings,
  saveChartConfig,
  accountsDashboard,
  save,
  remove,
  toggleLike,
  list,
  column,
  Problem,
} from './docs.js';

const page = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8');
const desk = page('desk.html');
const loginPage = page('login.html');
const parse = (v, fallback) => {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return fallback; }
};
const users = { Administrator: { name: 'Administrator', fullname: 'Administrator' } };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildTimezones() {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return ['Asia/Kolkata', 'UTC', 'America/New_York', 'Europe/London', 'Asia/Singapore', 'Asia/Dubai'];
  }
}

function emptyChartData(chartName) {
  const ch = accountsDashboard.dashboardCharts[chartName] || {};
  const label = ch.chart_name || chartName || 'Summary';
  if (ch.type === 'Donut' || ch.type === 'Pie') {
    return {
      labels: ['0-30', '31-60', '61-90', '91-120', '121+'],
      datasets: [{ name: label, values: [0, 0, 0, 0, 0] }],
      type: ch.type.toLowerCase(),
    };
  }
  const labels = MONTHS.slice(0, 6);
  return {
    labels,
    datasets: [{ name: label, values: labels.map(() => 0) }],
    type: (ch.type || 'Bar').toLowerCase(),
  };
}

// Inject saved Administrator profile / appearance / desk_settings into frappe.boot on /desk/* loads.
async function renderDesk() {
  try {
    await init();
    const [u, sys] = await Promise.all([getUserDoc(), getSystemSettings()]);
    const m = desk.match(/(frappe\.boot\s*=\s*)(\{[\s\S]*?\})(;\s*(?:<\/script>|frappe\.))/);
    if (!m) return desk;
    const boot = JSON.parse(m[2]);
    if (boot.sysdefaults) {
      boot.sysdefaults.use_classic_charts = '1';
      for (const k of ['app_name', 'time_format', 'first_day_of_the_week', 'session_expiry', 'date_format', 'number_format', 'disable_document_sharing', 'apply_strict_user_permissions', 'show_external_link_warning', 'enable_telemetry']) {
        if (sys[k] !== undefined && sys[k] !== null && sys[k] !== '') boot.sysdefaults[k] = sys[k];
      }
    }
    boot.desk_theme = u.desk_theme || boot.desk_theme || 'Light';
    if (boot.user) {
      Object.assign(boot.user, {
        desk_theme: u.desk_theme || 'Light',
        first_name: u.first_name || 'Administrator',
        last_name: u.last_name || '',
        email_signature: u.email_signature || '',
        language: u.language || 'en',
        mute_sounds: Number(u.mute_sounds || 0),
        show_absolute_datetime_in_timeline: Number(u.show_absolute_datetime_in_timeline || 0),
        send_me_a_copy: Number(u.send_me_a_copy || 0),
        send_read_receipt: Number(u.send_read_receipt || 0),
      });
    }
    if (boot.user_info?.Administrator) {
      boot.user_info.Administrator.fullname = u.full_name || 'Administrator';
      boot.user_info.Administrator.image = u.user_image || null;
      boot.user_info.Administrator.time_zone = u.time_zone || 'Asia/Kolkata';
    }
    if (boot.desk_settings) {
      for (const k of [
        'search_bar', 'notifications', 'bulk_actions', 'view_switcher',
        'form_sidebar', 'form_navigation_buttons', 'timeline', 'dashboard',
        'report_split_view', 'show_my_space',
      ]) {
        if (u[k] !== undefined && u[k] !== null) boot.desk_settings[k] = Number(u[k]);
      }
      if (u.dock_mode) boot.desk_settings.dock_mode = u.dock_mode;
    }
    if (boot.time_zone) boot.time_zone.user = u.time_zone || 'Asia/Kolkata';
    if (u.language) boot.lang = u.language;

    // Align Home & Assets workspace EditorJS content blocks with our Node backend items
    boot.home_page = 'Home';
    if (Array.isArray(boot.workspaces?.pages)) {
      const homeWs = boot.workspaces.pages.find((p) => p.name === 'Home');
      if (homeWs) {
        homeWs.content = JSON.stringify([
          { id: 'h_sc1', type: 'shortcut', data: { shortcut_name: 'New Vehicle', col: 4 } },
          { id: 'h_sc2', type: 'shortcut', data: { shortcut_name: 'New Driver', col: 4 } },
          { id: 'h_sc3', type: 'shortcut', data: { shortcut_name: 'New Delivery Trip', col: 4 } },
          { id: 'h_sc4', type: 'shortcut', data: { shortcut_name: 'New Shipment', col: 4 } },
          { id: 'h_sc5', type: 'shortcut', data: { shortcut_name: 'New Delivery Note', col: 4 } },
          { id: 'h_sc6', type: 'shortcut', data: { shortcut_name: 'New Customer', col: 4 } },
          { id: 'h_ch1', type: 'chart', data: { chart_name: 'Profit and Loss', col: 6 } },
          { id: 'h_ch2', type: 'chart', data: { chart_name: 'Bank Balance', col: 6 } },
          { id: 'h_nc1', type: 'number_card', data: { number_card_name: 'Sales Invoiced', col: 3 } },
          { id: 'h_nc2', type: 'number_card', data: { number_card_name: 'Payments Received', col: 3 } },
          { id: 'h_nc3', type: 'number_card', data: { number_card_name: 'Purchases Billed', col: 3 } },
          { id: 'h_nc4', type: 'number_card', data: { number_card_name: 'Payments Made', col: 3 } },
          { id: 'h_nc5', type: 'number_card', data: { number_card_name: 'Orders to Deliver', col: 3 } },
          { id: 'h_nc6', type: 'number_card', data: { number_card_name: 'Orders to Bill', col: 3 } },
          { id: 'h_nc7', type: 'number_card', data: { number_card_name: 'Purchases to Receive', col: 3 } },
          { id: 'h_nc8', type: 'number_card', data: { number_card_name: 'Purchases to Bill', col: 3 } },
          { id: 'h_nc9', type: 'number_card', data: { number_card_name: 'Active Customers', col: 3 } },
          { id: 'h_nc10', type: 'number_card', data: { number_card_name: 'Active Suppliers', col: 3 } },
          { id: 'h_nc11', type: 'number_card', data: { number_card_name: 'Total Active Items', col: 3 } },
          { id: 'h_nc12', type: 'number_card', data: { number_card_name: 'Total Stock Value', col: 3 } },
          { id: 'h_ql1', type: 'quick_list', data: { quick_list_name: 'Overdue Sales Invoices', col: 6 } },
          { id: 'h_ql2', type: 'quick_list', data: { quick_list_name: 'Open ToDos', col: 6 } },
          { id: 'h_nc13', type: 'number_card', data: { number_card_name: 'Users', col: 4 } },
          { id: 'h_nc14', type: 'number_card', data: { number_card_name: 'Error Logs', col: 4 } },
          { id: 'h_nc15', type: 'number_card', data: { number_card_name: 'Failed Scheduled Jobs', col: 4 } },
        ]);
      }
      const assetsWs = boot.workspaces.pages.find((p) => p.name === 'Assets');
      if (assetsWs) {
        assetsWs.content = JSON.stringify([
          { id: 'a_hdr1', type: 'header', data: { text: '<span class="h4"><b>Assets</b></span>', col: 12 } },
          { id: 'a_sc1', type: 'shortcut', data: { shortcut_name: 'Asset', col: 3 } },
          { id: 'a_sc2', type: 'shortcut', data: { shortcut_name: 'Asset Movement', col: 3 } },
          { id: 'a_sc3', type: 'shortcut', data: { shortcut_name: 'Asset Depreciation Schedule', col: 3 } },
          { id: 'a_sc4', type: 'shortcut', data: { shortcut_name: 'Asset Dashboard', col: 3 } },
          { id: 'a_cd1', type: 'card', data: { card_name: 'Assets', col: 6 } },
          { id: 'a_cd2', type: 'card', data: { card_name: 'Reports', col: 6 } },
        ]);
      }
    }

    // Clear any stale cached empty Page entries for Home/Assets/desktop from earlier runs
    const cacheBust = `<script>try{localStorage.removeItem("_page:Home");localStorage.removeItem("_page:Assets");localStorage.removeItem("_page:desktop");localStorage.removeItem("_page:dashboard-view");}catch(e){}</script>`;
    let patched = desk.replace(m[0], () => `${m[1]}${JSON.stringify(boot)}${m[3]}`);
    patched = patched.replace('data-island="" data-island-css=""', 'data-island="/assets/crm/flow-assistant.js" data-island-css=""');
    const themeMode = (u.desk_theme || 'Light').toLowerCase();
    if (themeMode === 'dark') {
      patched = patched.replace('data-theme-mode="light" data-theme="light"', 'data-theme-mode="dark" data-theme="dark"');
    } else if (themeMode === 'automatic') {
      patched = patched.replace('data-theme-mode="light" data-theme="light"', 'data-theme-mode="automatic" data-theme="light"');
    }
    return patched.includes('</head>') ? patched.replace('</head>', () => `${cacheBust}</head>`) : `${cacheBust}${patched}`;
  } catch (err) {
    console.error('renderDesk boot patch error:', err.message);
    return desk;
  }
}

function fmtINR(n) {
  return `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

async function handleFlowChat(rawMessage) {
  const q = String(rawMessage || '').trim();
  const lq = q.toLowerCase();
  const [summary, acc] = await Promise.all([getFullHomeSummary(), getAccountsStats()]);

  const includesAny = (words) => words.some((w) => lq.includes(w));

  // Search for a specific vehicle plate (e.g. TN-01-AB-1234 or partial)
  if (includesAny(['vehicle', 'truck', 'fleet', 'lorry', 'plate', 'reg'])) {
    const vehicles = await list('Vehicle');
    const hit = vehicles.find((v) => v.license_plate && lq.includes(String(v.license_plate).toLowerCase()));
    if (hit) {
      return {
        engine: 'Live Neon Query',
        reply: `**${hit.license_plate}**\nMake / Model: ${hit.make || '-'} ${hit.model || ''}\nFuel: ${hit.fuel_type || '-'}\nOdometer: ${hit.last_odometer ?? 0} km\nChassis: ${hit.chassis_no || '-'}`,
        actions: [{ label: `Open ${hit.license_plate}`, route: `/desk/vehicle/${encodeURIComponent(hit.name)}` }],
      };
    }
    const sample = vehicles.slice(0, 6).map((v) => `• ${v.license_plate} — ${v.make || ''} ${v.model || ''} (${v.fuel_type || 'Diesel'})`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Fleet Overview (${vehicles.length} vehicles)**\n${sample || 'No vehicles recorded yet.'}${vehicles.length > 6 ? `\n…and ${vehicles.length - 6} more.` : ''}`,
      actions: [
        { label: 'View Vehicles', route: '/desk/vehicle' },
        { label: 'New Vehicle', route: '/desk/vehicle/new-vehicle-1' },
      ],
    };
  }

  if (includesAny(['driver', 'license', 'licence'])) {
    const drivers = await list('Driver');
    const active = drivers.filter((d) => d.status === 'Active');
    const lines = drivers.slice(0, 6).map((d) => `• ${d.full_name || d.name} — ${d.status || 'Active'}${d.license_number ? ` (${d.license_number})` : ''}`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Drivers (${drivers.length} total, ${active.length} active)**\n${lines || 'No drivers recorded yet.'}`,
      actions: [
        { label: 'View Drivers', route: '/desk/driver' },
        { label: 'New Driver', route: '/desk/driver/new-driver-1' },
      ],
    };
  }

  if (includesAny(['trip', 'dispatch', 'delivery trip'])) {
    const trips = await list('Delivery Trip');
    const active = trips.filter((t) => ['Scheduled', 'In Transit'].includes(t.status));
    const lines = trips.slice(0, 6).map((t) => `• ${t.name} — ${t.vehicle || '-'} (${t.status || 'Draft'}) · ${fmtINR(t.freight_amount)}`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Delivery Trips (${trips.length} total, ${active.length} active)**\nTotal Freight: ${fmtINR(summary.financials.freightTotal)}\nTotal Fuel Cost: ${fmtINR(summary.financials.fuelTotal)}\n\n${lines || 'No trips recorded yet.'}`,
      actions: [
        { label: 'View Delivery Trips', route: '/desk/delivery-trip' },
        { label: 'New Trip', route: '/desk/delivery-trip/new-delivery-trip-1' },
      ],
    };
  }

  if (includesAny(['shipment', 'consignment', 'lr', 'awb'])) {
    const shipments = await list('Shipment');
    const lines = shipments.slice(0, 6).map((s) => `• ${s.name} — ${s.delivery_customer || '-'} (${s.status || 'Draft'}) · ${fmtINR(s.shipment_amount)}`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Shipments (${shipments.length} total, ${summary.counts.openShipments} open)**\nTotal Value: ${fmtINR(summary.financials.shipmentValue)}\n\n${lines || 'No shipments recorded yet.'}`,
      actions: [{ label: 'View Shipments', route: '/desk/shipment' }],
    };
  }

  if (includesAny(['purchase', 'vendor', 'bill', 'expense', 'payable', 'fuel bill'])) {
    const bills = await list('Purchase Invoice');
    const unpaid = bills.filter((b) => ['Unpaid', 'Partly Paid', 'Overdue'].includes(b.status));
    const lines = bills.slice(0, 6).map((b) => `• ${b.name} — ${b.supplier || '-'} · ${fmtINR(b.grand_total)} (${b.status})`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Purchase Invoices / Vendor Bills (${bills.length} total, ${unpaid.length} pending)**\nTotal Billed: ${fmtINR(acc.incomingBills)}\nPayments Made: ${fmtINR(acc.outgoingPay)}\nAccounts Payable: ${fmtINR(acc.apOutstanding)}\n\n${lines || 'No bills recorded yet.'}`,
      actions: [
        { label: 'View Purchase Invoices', route: '/desk/purchase-invoice' },
        { label: 'Payments', route: '/desk/payment-entry' },
      ],
    };
  }

  if (includesAny(['invoice', 'sales', 'overdue', 'receivable', 'revenue', 'income'])) {
    const invs = await list('Sales Invoice');
    const overdue = invs.filter((i) => ['Unpaid', 'Partly Paid', 'Overdue'].includes(i.status));
    const target = lq.includes('overdue') || lq.includes('pending') || lq.includes('unpaid') ? overdue : invs;
    const lines = target.slice(0, 6).map((i) => `• ${i.name} — ${i.customer || '-'} · ${fmtINR(i.grand_total)} (${i.status})`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Sales Invoices (${invs.length} total, ${overdue.length} unpaid/overdue)**\nSales Invoiced: ${fmtINR(acc.outgoingBills)}\nPayments Received: ${fmtINR(acc.incomingPay)}\nReceivable Balance: ${fmtINR(acc.arOutstanding)}\n\n${lines || 'No matching invoices found.'}`,
      actions: [
        { label: 'View Sales Invoices', route: '/desk/sales-invoice' },
        { label: 'Accounts Dashboard', route: '/desk/accounts/dashboard-view/Accounts' },
      ],
    };
  }

  if (includesAny(['bank', 'cash', 'balance', 'profit', 'loss', 'p&l', 'account', 'finance'])) {
    const netProfit = acc.outgoingBills - acc.incomingBills;
    return {
      engine: 'Live Neon Query',
      reply: `**Financial Snapshot — ${summary.company}**\nBank Balance: ${fmtINR(acc.bankBalance)}\nSales Invoiced: ${fmtINR(acc.outgoingBills)}\nPayments Received: ${fmtINR(acc.incomingPay)}\nPurchases Billed: ${fmtINR(acc.incomingBills)}\nPayments Made: ${fmtINR(acc.outgoingPay)}\nNet Operating Surplus: ${fmtINR(netProfit)}\nAR Outstanding: ${fmtINR(acc.arOutstanding)} · AP Outstanding: ${fmtINR(acc.apOutstanding)}`,
      actions: [
        { label: 'Accounts Dashboard', route: '/desk/accounts/dashboard-view/Accounts' },
        { label: 'Bank Account', route: '/desk/bank-account' },
        { label: 'Payment Entry', route: '/desk/payment-entry' },
      ],
    };
  }

  if (includesAny(['asset', 'depreciation', 'equipment'])) {
    const st = await getAssetStats();
    const lines = st.assets.slice(0, 6).map((a) => `• ${a.asset_name || a.name} — ${fmtINR(a.value_after_depreciation ?? a.gross_purchase_amount)}`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Assets (${st.totalAssets} total)**\nCurrent Value: ${fmtINR(st.totalValue)}\n\n${lines || 'No assets recorded yet.'}`,
      actions: [
        { label: 'View Assets', route: '/desk/asset' },
        { label: 'Asset Dashboard', route: '/desk/assets/dashboard-view/Asset' },
      ],
    };
  }

  if (includesAny(['customer', 'client', 'shipper'])) {
    const rows = await list('Customer');
    const lines = rows.slice(0, 8).map((c) => `• ${c.customer_name || c.name}`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Customers (${rows.length})**\n${lines || 'No customers recorded yet.'}`,
      actions: [{ label: 'View Customers', route: '/desk/customer' }],
    };
  }

  if (includesAny(['supplier', 'vendor'])) {
    const rows = await list('Supplier');
    const lines = rows.slice(0, 8).map((s) => `• ${s.supplier_name || s.name}`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Suppliers (${rows.length})**\n${lines || 'No suppliers recorded yet.'}`,
      actions: [{ label: 'View Suppliers', route: '/desk/supplier' }],
    };
  }

  if (includesAny(['todo', 'task', 'open task'])) {
    const todos = await list('ToDo');
    const open = todos.filter((t) => t.status === 'Open');
    const lines = open.slice(0, 6).map((t) => `• ${t.name} — ${t.description || 'Task'}`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Open ToDos (${open.length} of ${todos.length})**\n${lines || 'No open ToDos!'}`,
      actions: [{ label: 'View ToDos', route: '/desk/todo' }],
    };
  }

  if (includesAny(['event', 'calendar', 'schedule', 'meeting'])) {
    const events = await list('Event');
    const lines = events.slice(0, 6).map((e) => `• ${e.subject || e.name} (${e.starts_on || 'TBD'})`).join('\n');
    return {
      engine: 'Live Neon Query',
      reply: `**Events (${events.length})**\n${lines || 'No upcoming events scheduled.'}`,
      actions: [{ label: 'View Events', route: '/desk/event' }],
    };
  }

  // Default: rich live summary
  return {
    engine: 'Live Neon Query',
    reply: `**${summary.company} — Live Summary**\n• Fleet: **${summary.counts.vehicles}** vehicles · **${summary.counts.drivers}** drivers (${summary.counts.activeDrivers} active)\n• Operations: **${summary.counts.trips}** delivery trips (${summary.counts.activeTrips} active) · **${summary.counts.shipments}** shipments\n• Parties: **${summary.counts.customers}** customers · **${summary.counts.suppliers}** suppliers\n• Finance: Sales **${fmtINR(acc.outgoingBills)}** · Bills **${fmtINR(acc.incomingBills)}** · Bank **${fmtINR(acc.bankBalance)}**\n• Assets: **${summary.counts.assets}** worth **${fmtINR(summary.financials.assetValue)}**\n\nTry asking: *"Pending bills"*, *"Active trips"*, *"Fleet summary"*, *"Overdue invoices"*, *"Drivers"*, or *"Bank balance"*.`,
    actions: [
      { label: 'Home', route: '/desk/setup/home' },
      { label: 'Vehicles', route: '/desk/vehicle' },
      { label: 'Purchase Invoices', route: '/desk/purchase-invoice' },
      { label: 'Sales Invoices', route: '/desk/sales-invoice' },
    ],
  };
}

const methods = {
  // DocType meta & CRUD
  'frappe.desk.form.load.getdoctype': (a) => (known(a.doctype), meta[a.doctype]),
  'frappe.desk.form.load.getdoc': async (a) =>
    !a.name || a.name === 'new' || String(a.name).startsWith('new-')
      ? { message: [] }
      : { docs: [await get(a.doctype, a.name)], docinfo: { ...docinfo, doctype: a.doctype, name: a.name } },
  'frappe.client.get': async (a) => {
    let name = a.name;
    if (!name && a.filters) {
      const f = parse(a.filters, {});
      name = typeof f === 'string' ? f : f?.name;
    }
    if (!name || name === 'new' || String(name).startsWith('new-')) {
      return { message: null };
    }
    return { message: await get(a.doctype, name) };
  },
  'frappe.desk.form.save.savedocs': async (a) => {
    const input = parse(a.doc);
    const doc = await save(input);
    return { docs: [{ ...doc, localname: input.name }], docinfo: { ...docinfo, doctype: doc.doctype, name: doc.name } };
  },
  'frappe.client.delete': async (a) => (await remove(a.doctype, [a.name]), {}),
  'frappe.desk.reportview.delete_items': async (a) => (await remove(a.doctype, parse(a.items, [])), { message: [] }),
  'frappe.client.get_single_value': async (a) =>
    ({ message: await getSingleValue(a.doctype, a.field) }),

  // Generic get_value / set_value (used heavily by Sidebar Settings: Profile, Appearance, Preferences)
  'frappe.client.get_value': async (a) => {
    const parsedFilter = parse(a.filters, a.filters);
    const name = typeof parsedFilter === 'object' && parsedFilter !== null
      ? (parsedFilter.name || parsedFilter[1] || a.doctype)
      : (parsedFilter || a.doctype);
    const doc = await get(a.doctype, name);
    const fields = parse(a.fieldname, null);
    if (Array.isArray(fields)) {
      return { message: Object.fromEntries(fields.map((f) => [f, doc[f] ?? null])) };
    }
    const field = a.fieldname;
    return { message: { [field]: doc[field] ?? null } };
  },
  'frappe.client.set_value': async (a) => {
    let patch = {};
    const parsedField = parse(a.fieldname, null);
    if (parsedField && typeof parsedField === 'object' && !Array.isArray(parsedField)) {
      patch = parsedField;
    } else if (typeof a.fieldname === 'string') {
      patch = { [a.fieldname]: a.value };
    }
    if (a.doctype === 'User') {
      const updated = await updateUserFields(patch);
      return { message: updated };
    }
    const existing = await get(a.doctype, a.name || a.doctype);
    const updated = await save({ ...existing, ...patch, doctype: a.doctype, name: a.name || a.doctype });
    return { message: updated };
  },

  // Sidebar Settings endpoints (Profile, Appearance/Theme, Timezones, Session Defaults)
  'frappe.core.doctype.user.user.get_timezones': () => ({ message: { timezones: buildTimezones() } }),
  'frappe.core.doctype.user.user.switch_theme': async (a) => {
    const allowed = ['Light', 'Dark', 'Automatic'];
    const theme = allowed.includes(a.theme) ? a.theme : 'Light';
    await updateUserFields({ desk_theme: theme });
    return { message: theme };
  },
  'frappe.core.doctype.session_default_settings.session_default_settings.get_session_default_values': async () => {
    const u = await getUserDoc();
    return {
      message: JSON.stringify([
        {
          fieldname: 'company',
          fieldtype: 'Link',
          options: 'Company',
          label: 'Company',
          default: u.default_company || links.Company[0],
        },
      ]),
    };
  },
  'frappe.core.doctype.session_default_settings.session_default_settings.set_session_default_values': async (a) => {
    const defaults = parse(a.default_values, {});
    if (defaults.company) await updateUserFields({ default_company: defaults.company });
    return { message: 'success' };
  },

  // Per-DocType UI user settings
  'frappe.model.utils.user_settings.get': async (a) =>
    ({ message: JSON.stringify(await getUserSettings(a.doctype)) }),
  'frappe.model.utils.user_settings.save': async (a) =>
    ({ message: await saveUserSettings(a.doctype, parse(a.user_settings, {})) }),

  // Reportview & List endpoints
  'frappe.desk.reportview.get': async (a) => {
    const keys = [...parse(a.fields, []).map(column), '_comment_count'];
    const start = Number(a.start || 0);
    const rows = await list(a.doctype, { filters: parse(a.filters, []), orderBy: a.order_by });
    const values = rows.slice(start, start + Number(a.page_length || 20)).map((d) => keys.map((k) => d[k] ?? null));
    return { message: values.length ? { keys, values, user_info: users } : [] };
  },
  'frappe.desk.reportview.get_count': async (a) =>
    ({ message: (await list(a.doctype, { filters: parse(a.filters, []) })).length }),
  'frappe.desk.reportview.get_list': async (a) => {
    if (a.doctype === 'Dashboard Settings') {
      return { message: [await getDashboardSettings('Administrator')] };
    }
    if (a.doctype === 'Dashboard') {
      return { message: Object.values(accountsDashboard.dashboards) };
    }
    if (a.doctype === 'Number Card') {
      return { message: Object.values(accountsDashboard.numberCards) };
    }
    if (a.doctype === 'Dashboard Chart') {
      return { message: Object.values(accountsDashboard.dashboardCharts) };
    }
    return { message: [] };
  },
  'frappe.desk.listview.get_list_settings': () => ({}),

  // Dashboard View APIs (/desk/accounts/dashboard-view/Accounts & /desk/assets/dashboard-view/Asset)
  'frappe.desk.doctype.dashboard_settings.dashboard_settings.create_dashboard_settings': async (a) =>
    ({ message: await getDashboardSettings(a.user || 'Administrator') }),
  'frappe.desk.doctype.dashboard_settings.dashboard_settings.save_chart_config': async (a) =>
    ({ message: await saveChartConfig('Administrator', a.chart_name, parse(a.config, {}), a.reset) }),
  'frappe.desk.doctype.number_card.number_card.get_result': async (a) => {
    const doc = parse(a.doc, {});
    const nm = String(doc?.name || doc?.label || '');
    if (doc?.document_type === 'Asset' || /asset/i.test(nm)) {
      const stats = await getAssetStats();
      if (nm === 'Total Assets') return { message: stats.totalAssets };
      if (nm === 'New Assets (This Year)') return { message: stats.newThisYear };
      if (nm === 'Asset Value' || doc.function === 'Sum') return { message: stats.totalValue };
      return { message: stats.totalAssets };
    }
    const acc = await getAccountsStats();
    const map = {
      'Total Outgoing Bills': acc.outgoingBills,
      'Sales Invoiced': acc.outgoingBills,
      'Total Incoming Bills': acc.incomingBills,
      'Purchases Billed': acc.incomingBills,
      'Total Incoming Payment': acc.incomingPay,
      'Payments Received': acc.incomingPay,
      'Total Outgoing Payment': acc.outgoingPay,
      'Payments Made': acc.outgoingPay,
      'Orders to Deliver': acc.ordersToDeliver,
      'Orders to Bill': acc.ordersToBill,
      'Purchases to Receive': acc.purchasesToReceive,
      'Purchases to Bill': acc.purchasesToBill,
      'Active Customers': acc.customers,
      'Active Suppliers': acc.suppliers,
      'Total Active Items': acc.items,
      'Total Stock Value': acc.stockValue,
      Users: acc.users,
      'Error Logs': acc.errorLogs,
      'Failed Scheduled Jobs': acc.failedJobs,
    };
    return { message: Object.hasOwn(map, nm) ? map[nm] : 0 };
  },
  'frappe.desk.doctype.number_card.number_card.get_percentage_difference': () => ({ message: 0 }),
  'frappe.desk.doctype.number_card.number_card.get_cards_for_user': () =>
    ({ message: Object.keys(accountsDashboard.numberCards).map((k) => [k]) }),
  'frappe.desk.doctype.dashboard_chart.dashboard_chart.get': async (a) => {
    const cn = String(a.chart_name || '');
    if (/category-wise asset value/i.test(cn)) {
      const st = await getAssetStats();
      const labels = Object.keys(st.byCategory);
      return {
        message: {
          labels: labels.length ? labels : ['No Assets'],
          datasets: [{ name: 'Asset Value', values: labels.length ? Object.values(st.byCategory) : [0] }],
          type: 'donut',
        },
      };
    }
    if (/location-wise asset value/i.test(cn)) {
      const st = await getAssetStats();
      const labels = Object.keys(st.byLocation);
      return {
        message: {
          labels: labels.length ? labels : ['No Assets'],
          datasets: [{ name: 'Asset Value', values: labels.length ? Object.values(st.byLocation) : [0] }],
          type: 'donut',
        },
      };
    }
    if (/asset value analytics/i.test(cn)) {
      const st = await getAssetStats();
      const labels = st.assets.map((x) => x.asset_name || x.name);
      return {
        message: {
          labels: labels.length ? labels : ['No Assets'],
          datasets: [{ name: 'Current Value (INR)', values: labels.length ? st.assets.map((x) => Number(x.value_after_depreciation ?? x.gross_purchase_amount ?? 0)) : [0] }],
          type: 'bar',
        },
      };
    }
    const acc = await getAccountsStats();
    if (/profit and loss/i.test(cn)) {
      const net = acc.outgoingBills - acc.incomingBills;
      return {
        message: {
          labels: ['Income', 'Expenses', 'Net Profit'],
          datasets: [{ name: 'Profit & Loss (INR)', values: [acc.outgoingBills, acc.incomingBills, net] }],
          type: 'bar',
        },
      };
    }
    if (/accounts receivable/i.test(cn)) {
      return {
        message: {
          labels: ['Outstanding', 'Collected'],
          datasets: [{ name: 'Receivables (INR)', values: [acc.arOutstanding, acc.incomingPay] }],
          type: 'donut',
        },
      };
    }
    if (/accounts payable/i.test(cn)) {
      return {
        message: {
          labels: ['Outstanding', 'Paid'],
          datasets: [{ name: 'Payables (INR)', values: [acc.apOutstanding, acc.outgoingPay] }],
          type: 'donut',
        },
      };
    }
    if (/outgoing bills/i.test(cn)) {
      return { message: { labels: acc.outgoingSeries.labels, datasets: [{ name: 'Outgoing Bills', values: acc.outgoingSeries.values }], type: 'bar' } };
    }
    if (/incoming bills/i.test(cn)) {
      return { message: { labels: acc.incomingSeries.labels, datasets: [{ name: 'Incoming Bills', values: acc.incomingSeries.values }], type: 'bar' } };
    }
    if (/bank balance/i.test(cn)) {
      const bal = acc.bankBalance;
      return {
        message: {
          labels: ['Oct 2026', 'Nov 2026', 'Dec 2026'],
          datasets: [{ name: 'HDFC Current Balance', values: [Math.round(bal * 0.92), Math.round(bal * 0.96), Math.round(bal)] }],
          type: 'line',
        },
      };
    }
    return { message: emptyChartData(a.chart_name) };
  },
  'frappe.desk.doctype.dashboard_chart_source.dashboard_chart_source.get_config': (a) => ({
    message: `frappe.provide("frappe.dashboards.chart_sources"); frappe.dashboards.chart_sources[${JSON.stringify(a.name || '')}] = { method: "frappe.desk.doctype.dashboard_chart.dashboard_chart.get", filters: [] };`,
  }),
  'frappe.desk.query_report.get_script': (a) => {
    const reportName = String(a.report_name || '');
    return {
      message: {
        script: `frappe.provide("frappe.query_reports"); frappe.query_reports[${JSON.stringify(reportName)}] = { filters: [] };`,
        html_format: null,
        execution_time: 0,
        filters: [],
        custom_report_name: null,
      },
    };
  },
  'frappe.desk.query_report.get_data_for_custom_field': () => ({ message: [] }),
  'frappe.desk.query_report.save_report': (a) => ({ message: a.name || a.report_name || 'Saved' }),
  'frappe.desk.query_report.run': async (a) => {
    const reportName = String(a.report_name || '');
    if (reportName === 'Fixed Asset Register') {
      const stats = await getAssetStats();
      const filters = parse(a.filters, {});
      const isCategory = /category/i.test(String(filters.group_by || ''));
      const isLocation = /location/i.test(String(filters.group_by || ''));
      const map = isCategory ? stats.byCategory : isLocation ? stats.byLocation : stats.byCategory;
      const labels = Object.keys(map).length ? Object.keys(map) : ['No Assets Yet'];
      const values = Object.keys(map).length ? Object.values(map) : [0];
      const result = stats.assets.map((asset) => ({
        asset_id: asset.name,
        asset_name: asset.asset_name,
        asset_category: asset.asset_category,
        location: asset.location,
        status: asset.status,
        gross_purchase_amount: Number(asset.gross_purchase_amount || 0),
        value_after_depreciation: Number(asset.value_after_depreciation || 0),
      }));
      return {
        message: {
          result,
          columns: [
            { fieldname: 'asset_id', label: 'Asset ID', fieldtype: 'Link', options: 'Asset', width: 150 },
            { fieldname: 'asset_name', label: 'Asset Name', fieldtype: 'Data', width: 180 },
            { fieldname: 'asset_category', label: 'Category', fieldtype: 'Data', width: 150 },
            { fieldname: 'location', label: 'Location', fieldtype: 'Data', width: 130 },
            { fieldname: 'status', label: 'Status', fieldtype: 'Data', width: 120 },
            { fieldname: 'gross_purchase_amount', label: 'Gross Purchase', fieldtype: 'Currency', width: 130 },
            { fieldname: 'value_after_depreciation', label: 'Current Value', fieldtype: 'Currency', width: 130 },
          ],
          chart: {
            type: isCategory || isLocation ? 'donut' : 'bar',
            data: { labels, datasets: [{ name: 'Asset Value', values }] },
          },
          report_summary: [
            { label: 'Total Assets', value: stats.totalAssets, datatype: 'Int' },
            { label: 'Total Value', value: stats.totalValue, datatype: 'Currency' },
          ],
        },
      };
    }
    if (reportName === 'General Ledger') {
      const [gl, si, pi, pe] = await Promise.all([
        list('GL Entry'),
        list('Sales Invoice'),
        list('Purchase Invoice'),
        list('Payment Entry'),
      ]);
      const rows = [];
      for (const e of gl) {
        rows.push({
          posting_date: e.posting_date || '',
          account: e.account || '-',
          party: e.party || '',
          voucher_type: e.voucher_type || 'GL Entry',
          voucher_no: e.voucher_no || e.name,
          debit: Number(e.debit || 0),
          credit: Number(e.credit || 0),
          remarks: e.remarks || '',
        });
      }
      if (!rows.length) {
        for (const s of si) {
          rows.push({ posting_date: s.posting_date || '', account: 'Freight Revenue - DT', party: s.customer || '', voucher_type: 'Sales Invoice', voucher_no: s.name, debit: 0, credit: Number(s.grand_total || 0), remarks: s.status || '' });
          rows.push({ posting_date: s.posting_date || '', account: 'Debtors - DT', party: s.customer || '', voucher_type: 'Sales Invoice', voucher_no: s.name, debit: Number(s.grand_total || 0), credit: 0, remarks: s.status || '' });
        }
        for (const p of pi) {
          rows.push({ posting_date: p.posting_date || '', account: 'Fuel & Maintenance Expense - DT', party: p.supplier || '', voucher_type: 'Purchase Invoice', voucher_no: p.name, debit: Number(p.grand_total || 0), credit: 0, remarks: p.expense_category || p.status || '' });
          rows.push({ posting_date: p.posting_date || '', account: 'Creditors - DT', party: p.supplier || '', voucher_type: 'Purchase Invoice', voucher_no: p.name, debit: 0, credit: Number(p.grand_total || 0), remarks: p.status || '' });
        }
        for (const pay of pe) {
          const amt = Number(pay.base_received_amount || pay.base_paid_amount || 0);
          const isRecv = pay.payment_type === 'Receive';
          rows.push({ posting_date: pay.posting_date || '', account: 'HDFC Bank - DT', party: pay.party || '', voucher_type: 'Payment Entry', voucher_no: pay.name, debit: isRecv ? amt : 0, credit: isRecv ? 0 : amt, remarks: pay.mode_of_payment || '' });
        }
      }
      rows.sort((x, y) => String(y.posting_date).localeCompare(String(x.posting_date)));
      const totDebit = rows.reduce((s, r) => s + r.debit, 0);
      const totCredit = rows.reduce((s, r) => s + r.credit, 0);
      return {
        message: {
          result: rows,
          columns: [
            { fieldname: 'posting_date', label: 'Posting Date', fieldtype: 'Date', width: 110 },
            { fieldname: 'account', label: 'Account', fieldtype: 'Data', width: 200 },
            { fieldname: 'party', label: 'Party', fieldtype: 'Data', width: 160 },
            { fieldname: 'voucher_type', label: 'Voucher Type', fieldtype: 'Data', width: 130 },
            { fieldname: 'voucher_no', label: 'Voucher No', fieldtype: 'Dynamic Link', options: 'voucher_type', width: 160 },
            { fieldname: 'debit', label: 'Debit (INR)', fieldtype: 'Currency', width: 120 },
            { fieldname: 'credit', label: 'Credit (INR)', fieldtype: 'Currency', width: 120 },
            { fieldname: 'remarks', label: 'Remarks', fieldtype: 'Data', width: 160 },
          ],
          chart: {
            type: 'bar',
            data: { labels: ['Total Debit', 'Total Credit'], datasets: [{ name: 'INR', values: [totDebit, totCredit] }] },
          },
          report_summary: [
            { label: 'Total Debit', value: totDebit, datatype: 'Currency' },
            { label: 'Total Credit', value: totCredit, datatype: 'Currency' },
            { label: 'Entries', value: rows.length, datatype: 'Int' },
          ],
        },
      };
    }
    const isAgeing = /receivable|payable/i.test(reportName);
    const acc = await getAccountsStats();
    const chartData = isAgeing
      ? {
          labels: ['0-30 Days', '31-60 Days', '61-90 Days', '91-120 Days', '121+ Days'],
          datasets: [{
            name: reportName,
            values: [/receivable/i.test(reportName) ? acc.arOutstanding : acc.apOutstanding, 0, 0, 0, 0],
          }],
          type: 'donut',
        }
      : {
          labels: ['Outgoing Bills', 'Incoming Bills', 'Payments Received', 'Payments Made'],
          datasets: [
            { name: 'Amount (INR)', values: [acc.outgoingBills, acc.incomingBills, acc.incomingPay, acc.outgoingPay] },
          ],
          type: 'bar',
        };
    return {
      message: {
        result: [],
        columns: [],
        chart: { type: chartData.type, data: chartData },
        report_summary: [],
      },
    };
  },

  // Desk pages & Workspaces (/desk/setup/home, /desk/assets, etc.)
  'frappe.desk.desktop.get_home_summary': async () => ({ message: await getFullHomeSummary() }),
  'frappe.desk.desk_page.getpage': async (a) => {
    const name = a.name || 'Home';
    const isHome = /^home$/i.test(name) || /^desktop$/i.test(name);
    const isAssets = /^assets$/i.test(name);
    const homeScript = `
frappe.provide("frappe.pages");
frappe.pages[${JSON.stringify(name)}] = frappe.pages[${JSON.stringify(name)}] || {};
frappe.pages[${JSON.stringify(name)}].on_page_load = function(wrapper) {
  var page = frappe.ui.make_app_page({ parent: wrapper, title: "Home", single_column: true });
  var $main = $(page.main);
  var dismissedKey = "transport_home_onboarding_dismissed";
  var skippedKey = "transport_home_onboarding_skipped";
  var getSkipped = function() { try { return JSON.parse(localStorage.getItem(skippedKey) || "[]"); } catch(e) { return []; } };
  var fmtINR = function(v) {
    return "₹ " + Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  var greeting = function() {
    var h = new Date().getHours();
    return h < 12 ? "Good morning" : (h < 17 ? "Good afternoon" : "Good evening");
  };
  var esc = function(s) { return frappe.utils.escape_html(String(s == null ? "" : s)); };
  var badgeColor = function(st) {
    if (st === "Completed" || st === "Delivered" || st === "Active") return "green";
    if (st === "In Transit" || st === "In Progress" || st === "To Bill") return "orange";
    if (st === "Scheduled" || st === "Booked" || st === "Submitted") return "blue";
    if (st === "Cancelled" || st === "Suspended") return "red";
    return "gray";
  };

  var render = function() {
    frappe.call({
      method: "frappe.desk.desktop.get_home_summary",
      type: "GET",
      callback: function(r) {
        var d = r.message || {};
        var c = d.counts || {};
        var f = d.financials || {};
        var steps = d.onboarding || [];
        var skipped = getSkipped();
        var doneCount = steps.filter(function(s) { return s.done; }).length;
        var skipCount = steps.filter(function(s) { return !s.done && skipped.indexOf(s.id) !== -1; }).length;
        var activeIdx = steps.findIndex(function(s) { return !s.done && skipped.indexOf(s.id) === -1; });
        var dismissed = localStorage.getItem(dismissedKey) === "1";

        var onboardingHtml = "";
        if (!dismissed && steps.length) {
          var segs = steps.map(function(s) {
            var bg = s.done ? "var(--text-color)" : (skipped.indexOf(s.id) !== -1 ? "var(--gray-500)" : "var(--border-color)");
            return '<div style="height:3px;flex:1;border-radius:99px;background:' + bg + ';"></div>';
          }).join("");
          var stepRows = steps.map(function(s, i) {
            var isSkipped = !s.done && skipped.indexOf(s.id) !== -1;
            var isActive = i === activeIdx;
            if (isActive) {
              return '<div style="border:1px solid var(--border-color);border-radius:10px;padding:14px 16px;margin:8px 0;background:var(--fg-color);">'
                + '<div style="font-size:13.5px;font-weight:600;color:var(--text-color);">' + esc(s.label) + ' <span style="font-weight:400;color:var(--text-muted);margin-left:6px;">' + esc(s.sub) + '</span></div>'
                + '<div style="margin-top:10px;display:flex;gap:8px;align-items:center;">'
                + '<a href="' + s.route + '" class="btn btn-default btn-sm" style="background:var(--text-color);color:var(--bg-color);border:none;font-weight:500;">' + esc(s.cta) + ' &rarr;</a>'
                + '<button type="button" class="btn btn-default btn-sm js-ob-skip" data-id="' + s.id + '">Skip</button>'
                + '</div></div>';
            }
            var icon = s.done ? '<span style="color:#16a34a;margin-right:8px;">&#10003;</span>' : (isSkipped ? '<span style="color:var(--text-muted);margin-right:8px;">&#9675;</span>' : '<span style="color:var(--text-muted);margin-right:8px;">&#8226;</span>');
            var rightTag = s.done ? '<span style="font-size:11.5px;color:#16a34a;">Done</span>' : (isSkipped ? '<span style="font-size:11.5px;color:var(--text-muted);">Skipped</span>' : '');
            return '<a href="' + s.route + '" style="display:flex;align-items:center;justify-content:space-between;padding:9px 12px;border-radius:8px;text-decoration:none;color:var(--text-color);font-size:13px;">'
              + '<span>' + icon + '<b>' + esc(s.label) + '</b> <span style="color:var(--text-muted);margin-left:6px;">' + esc(s.sub) + '</span></span>'
              + rightTag + '</a>';
          }).join("");

          onboardingHtml = '<div style="border:1px solid var(--border-color);border-radius:12px;background:var(--card-bg);padding:20px 22px;margin-bottom:20px;">'
            + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">'
            + '<div><div style="font-size:16px;font-weight:600;color:var(--text-color);">' + greeting() + ', ' + esc(d.greetingName || "Administrator") + '</div>'
            + '<div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">Get to know Transport ERP &middot; ' + doneCount + ' of ' + steps.length + ' done' + (skipCount ? ' &middot; ' + skipCount + ' skipped' : '') + '</div></div>'
            + '<button type="button" class="btn btn-xs btn-default js-ob-dismiss" style="background:transparent;border:none;color:var(--text-muted);font-size:12.5px;">Dismiss</button></div>'
            + '<div style="display:flex;gap:6px;margin:14px 0 12px;">' + segs + '</div>'
            + stepRows + '</div>';
        }

        var shortcuts = [
          { label: "New Vehicle", route: "/desk/vehicle/new-vehicle-1" },
          { label: "New Driver", route: "/desk/driver/new-driver-1" },
          { label: "New Delivery Trip", route: "/desk/delivery-trip/new-delivery-trip-1" },
          { label: "New Shipment", route: "/desk/shipment/new-shipment-1" },
          { label: "New Delivery Note", route: "/desk/delivery-note/new-delivery-note-1" },
          { label: "New Customer", route: "/desk/customer/new-customer-1" }
        ];
        var scHtml = shortcuts.map(function(s) {
          return '<a href="' + s.route + '" style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border:1px solid var(--border-color);border-radius:10px;background:var(--card-bg);color:var(--text-color);text-decoration:none;font-size:13px;font-weight:500;">'
            + '<span>' + esc(s.label) + '</span><span style="color:var(--text-muted);font-size:13px;">&#8599;</span></a>';
        }).join("");

        // Bar chart: Trip Freight vs Fuel Cost
        var maxVal = Math.max(1, f.freightTotal || 0, f.fuelTotal || 0, f.shipmentValue || 0, f.deliveryNoteValue || 0);
        var barRow = function(lbl, val, col) {
          var pct = Math.max(2, Math.round((Number(val || 0) / maxVal) * 100));
          return '<div style="margin-bottom:10px;">'
            + '<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;"><span style="color:var(--text-muted);">' + lbl + '</span><span style="font-weight:600;color:var(--text-color);">' + fmtINR(val) + '</span></div>'
            + '<div style="height:8px;border-radius:99px;background:var(--control-bg);overflow:hidden;"><div style="height:100%;width:' + pct + '%;background:' + col + ';border-radius:99px;"></div></div></div>';
        };
        var chartsHtml = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-bottom:18px;">'
          + '<div style="border:1px solid var(--border-color);border-radius:12px;background:var(--card-bg);padding:18px 20px;">'
          + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;"><span style="font-weight:600;font-size:13.5px;color:var(--text-color);">Profit and Loss (Transport)</span>'
          + '<a href="/desk/accounts/dashboard-view/Accounts" style="font-size:12px;color:var(--text-muted);text-decoration:none;">Open Accounts &nearr;</a></div>'
          + ((f.freightTotal || f.fuelTotal || f.shipmentValue)
            ? barRow("Trip Freight", f.freightTotal, "#2490EF")
              + barRow("Est. Fuel Cost", f.fuelTotal, "#F59E0B")
              + barRow("Shipments Value", f.shipmentValue, "#10B981")
              + barRow("Delivery Notes", f.deliveryNoteValue, "#6366F1")
            : '<div style="padding:36px 0;text-align:center;color:var(--text-muted);font-size:13px;">Your income and expenses over the year, and what&#39;s left as profit.</div>')
          + '</div>'
          + '<div style="border:1px solid var(--border-color);border-radius:12px;background:var(--card-bg);padding:18px 20px;display:flex;flex-direction:column;justify-content:space-between;">'
          + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;"><span style="font-weight:600;font-size:13.5px;color:var(--text-color);">Bank Balance</span>'
          + '<span style="font-size:11.5px;color:var(--text-muted);border:1px solid var(--border-color);border-radius:6px;padding:3px 8px;">Last Year &middot; Monthly</span></div>'
          + '<div style="border:1px solid var(--border-color);border-radius:8px;background:var(--control-bg);padding:14px 16px;font-size:12.5px;color:var(--text-muted);display:flex;gap:10px;align-items:flex-start;">'
          + '<span style="color:#F59E0B;font-size:15px;">&#9888;</span>'
          + '<span>Choose a bank account in this chart&#39;s filters, or set a default bank account on <b>' + esc(d.company || "Company") + '</b>, to see its balance.</span></div>'
          + '</div></div>';

        var card = function(lbl, val, route, color) {
          return '<a href="' + route + '" style="display:block;border:1px solid var(--border-color);border-radius:10px;background:var(--card-bg);padding:14px 16px;text-decoration:none;">'
            + '<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">' + esc(lbl) + '</div>'
            + '<div style="font-size:20px;font-weight:600;color:' + (color || 'var(--text-color)') + ';">' + esc(val) + '</div></a>';
        };
        var kpiHtml = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-bottom:20px;">'
          + card("Freight Invoiced", fmtINR(f.freightTotal), "/desk/delivery-trip")
          + card("Est. Fuel Spend", fmtINR(f.fuelTotal), "/desk/delivery-trip")
          + card("Shipments Value", fmtINR(f.shipmentValue), "/desk/shipment")
          + card("Delivery Notes", fmtINR(f.deliveryNoteValue), "/desk/delivery-note")
          + card("Active Trips", c.activeTrips || 0, "/desk/delivery-trip")
          + card("Completed Trips", c.completedTrips || 0, "/desk/delivery-trip")
          + card("Open Shipments", c.openShipments || 0, "/desk/shipment")
          + card("Pending Notes", c.pendingNotes || 0, "/desk/delivery-note")
          + card("Active Customers", c.customers || 0, "/desk/customer")
          + card("Active Suppliers", c.suppliers || 0, "/desk/supplier")
          + card("Total Vehicles", c.vehicles || 0, "/desk/vehicle")
          + card("Total Drivers", c.drivers || 0, "/desk/driver")
          + '</div>';

        var tripRows = (d.recentTrips || []).map(function(t) {
          return '<a href="/desk/delivery-trip/' + encodeURIComponent(t.name) + '" style="display:flex;justify-content:space-between;align-items:center;padding:10px 4px;border-bottom:1px solid var(--border-color);text-decoration:none;color:var(--text-color);font-size:12.5px;">'
            + '<span><b>' + esc(t.name) + '</b> <span style="color:var(--text-muted);margin-left:6px;">' + esc(t.vehicle || "") + '</span></span>'
            + '<span class="indicator-pill no-indicator-dot ' + badgeColor(t.status) + '">' + esc(t.status) + '</span></a>';
        }).join("") || '<div style="padding:28px 0;text-align:center;color:var(--text-muted);font-size:13px;">No Data...</div>';

        var shipRows = (d.recentShipments || []).map(function(s) {
          return '<a href="/desk/shipment/' + encodeURIComponent(s.name) + '" style="display:flex;justify-content:space-between;align-items:center;padding:10px 4px;border-bottom:1px solid var(--border-color);text-decoration:none;color:var(--text-color);font-size:12.5px;">'
            + '<span><b>' + esc(s.awb_number || s.name) + '</b> <span style="color:var(--text-muted);margin-left:6px;">' + esc(s.customer || "") + '</span></span>'
            + '<span class="indicator-pill no-indicator-dot ' + badgeColor(s.status) + '">' + esc(s.status) + '</span></a>';
        }).join("") || '<div style="padding:28px 0;text-align:center;color:var(--text-muted);font-size:13px;">No Data...</div>';

        var quickHtml = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-bottom:20px;">'
          + '<div style="border:1px solid var(--border-color);border-radius:12px;background:var(--card-bg);padding:16px 18px;">'
          + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><span style="font-weight:600;font-size:13.5px;color:var(--text-color);">Recent Delivery Trips</span>'
          + '<a href="/desk/delivery-trip/new-delivery-trip-1" style="color:var(--text-muted);text-decoration:none;font-size:16px;" title="New">+</a></div>'
          + tripRows
          + '<a href="/desk/delivery-trip" class="btn btn-default btn-sm btn-block" style="margin-top:12px;">View List</a></div>'
          + '<div style="border:1px solid var(--border-color);border-radius:12px;background:var(--card-bg);padding:16px 18px;">'
          + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><span style="font-weight:600;font-size:13.5px;color:var(--text-color);">Open Shipments</span>'
          + '<a href="/desk/shipment/new-shipment-1" style="color:var(--text-muted);text-decoration:none;font-size:16px;" title="New">+</a></div>'
          + shipRows
          + '<a href="/desk/shipment" class="btn btn-default btn-sm btn-block" style="margin-top:12px;">View List</a></div></div>';

        var bottomHtml = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">'
          + card("Users", c.users || 1, "/desk/user?enabled=1", "#22c55e")
          + card("Error Logs", c.errorLogs || 0, "/desk/system-settings", "#ef4444")
          + card("Failed Scheduled Jobs", c.failedJobs || 0, "/desk/system-settings", "#ef4444")
          + '</div>';

        $main.html(
          '<div style="padding:18px 22px 40px;max-width:1180px;margin:0 auto;">'
          + onboardingHtml
          + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;margin-bottom:18px;">' + scHtml + '</div>'
          + chartsHtml + kpiHtml + quickHtml + bottomHtml
          + '</div>'
        );

        $main.find(".js-ob-dismiss").on("click", function() { localStorage.setItem(dismissedKey, "1"); render(); });
        $main.find(".js-ob-skip").on("click", function() {
          var id = $(this).attr("data-id");
          var list = getSkipped();
          if (list.indexOf(id) === -1) list.push(id);
          localStorage.setItem(skippedKey, JSON.stringify(list));
          render();
        });
      }
    });
  };
  $(wrapper).on("show", render);
  render();
};
`;
    const assetsScript = `
frappe.pages[${JSON.stringify(name)}].on_page_load = function(wrapper) {
  var page = frappe.ui.make_app_page({ parent: wrapper, title: "Assets", single_column: true });
  var $main = $(page.main);
  var render = function() {
    frappe.call({
      method: "frappe.desk.desktop.get_desktop_page",
      args: { page: { name: "Assets", title: "Assets", public: 1 } },
      type: "GET",
      callback: function(r) {
        var d = r.message || {};
        var shortcuts = (d.shortcuts && d.shortcuts.items) || [];
        var cards = (d.cards && d.cards.items) || [];
        var routeFor = function(it) {
          if (it.type === "Dashboard" || it.link_type === "Dashboard") return "/desk/assets/dashboard-view/" + encodeURIComponent(it.link_to);
          return "/desk/" + frappe.router.slug(it.link_to);
        };
        var scHtml = shortcuts.map(function(s) {
          var badge = typeof s.count === "number" ? '<span class="indicator-pill no-indicator-dot gray">' + s.count + '</span>' : '';
          return '<a href="' + routeFor(s) + '" style="text-decoration:none;color:var(--text-color);display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border:1px solid var(--border-color);border-radius:10px;background:var(--card-bg);">'
            + '<span style="font-weight:500;font-size:13px;">' + frappe.utils.escape_html(s.label) + '</span>' + badge + '</a>';
        }).join('');
        var cardHtml = cards.map(function(c) {
          var links = (c.links || []).map(function(l) {
            return '<a href="' + routeFor(l) + '" style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;color:var(--text-color);text-decoration:none;font-size:13px;">'
              + '<span>' + frappe.utils.escape_html(l.label) + '</span><span style="color:var(--text-muted);">&#8599;</span></a>';
          }).join('');
          return '<div style="border:1px solid var(--border-color);border-radius:10px;background:var(--card-bg);padding:14px 16px;">'
            + '<div style="font-weight:600;font-size:14px;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid var(--border-color);">' + frappe.utils.escape_html(c.label) + '</div>' + links + '</div>';
        }).join('');
        $main.html('<div style="padding:18px 22px;max-width:1180px;margin:0 auto;">'
          + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-bottom:20px;">' + scHtml + '</div>'
          + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;">' + cardHtml + '</div></div>');
      }
    });
  };
  $(wrapper).on("show", render);
  render();
};
`;
    const isPermMgr = name === 'permission-manager';
    const permScript = `
frappe.pages["permission-manager"].on_page_load = function(wrapper) {
  var page = frappe.ui.make_app_page({ parent: wrapper, title: "Role Permissions Manager", single_column: true });
  var dts = ["Vehicle","Driver","Delivery Trip","Shipment","Delivery Note","Customer","Supplier","Address","Asset","Asset Depreciation Schedule","Asset Movement","Company","User","Role","Branch","Department","Designation","System Settings","Global Defaults","Delivery Settings","Print Settings"];
  var rows = dts.map(function(dt) {
    return '<tr><td style="font-weight:500;">' + dt + '</td><td>System Manager</td><td>&#10003;</td><td>&#10003;</td><td>&#10003;</td><td>&#10003;</td><td><a href="/desk/' + frappe.router.slug(dt) + '">Open &nearr;</a></td></tr>';
  }).join('');
  $(page.main).html('<div style="padding:18px 22px;max-width:1100px;margin:0 auto;">'
    + '<div style="border:1px solid var(--border-color);border-radius:10px;background:var(--card-bg);overflow:hidden;">'
    + '<div style="padding:14px 16px;border-bottom:1px solid var(--border-color);font-weight:600;">Active Permissions (Single-User Administrator Mode)</div>'
    + '<table class="table table-hover" style="margin:0;font-size:13px;"><thead><tr><th>DocType</th><th>Role</th><th>Read</th><th>Write</th><th>Create</th><th>Delete</th><th>Link</th></tr></thead><tbody>' + rows + '</tbody></table>'
    + '</div></div>');
};
`;
    const isDashView = name === 'dashboard-view';
    const dashViewScript = `
frappe.provide("frappe.pages");
frappe.pages["dashboard-view"] = frappe.pages["dashboard-view"] || {};
frappe.pages["dashboard-view"].on_page_load = function(wrapper) {
  var page = frappe.ui.make_app_page({ parent: wrapper, title: "Dashboard", single_column: true });
  var $main = $(page.main);
  var fmtINR = function(v) {
    return "₹ " + Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };
  var esc = function(s) { return frappe.utils.escape_html(String(s == null ? "" : s)); };
  var currentName = function() {
    var r = frappe.get_route() || [];
    var idx = r.indexOf("dashboard-view");
    if (idx !== -1 && r[idx + 1]) return decodeURIComponent(r[idx + 1]);
    var p = window.location.pathname.split("/").filter(Boolean);
    var pi = p.indexOf("dashboard-view");
    return pi !== -1 && p[pi + 1] ? decodeURIComponent(p[pi + 1]) : "Accounts";
  };
  var renderBars = function(data) {
    var labels = (data && data.labels) || [];
    var vals = (data && data.datasets && data.datasets[0] && data.datasets[0].values) || [];
    var max = Math.max.apply(null, vals.map(function(v) { return Math.abs(Number(v || 0)); }).concat([1]));
    if (!labels.length) return '<div style="color:var(--text-muted);font-size:13px;padding:24px 0;text-align:center;">No data yet</div>';
    return '<div style="display:flex;flex-direction:column;gap:8px;padding-top:6px;">' + labels.map(function(lbl, i) {
      var val = Number(vals[i] || 0);
      var pct = Math.max(2, Math.round((Math.abs(val) / max) * 100));
      var col = val < 0 ? "#ef4444" : "#2563eb";
      return '<div><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;"><span>' + esc(lbl) + '</span><b>' + esc(fmtINR(val)) + '</b></div>'
        + '<div style="height:8px;border-radius:999px;background:var(--control-bg);overflow:hidden;"><div style="height:100%;width:' + pct + '%;background:' + col + ';border-radius:999px;"></div></div></div>';
    }).join("") + '</div>';
  };
  var load = function() {
    var dn = currentName();
    page.set_title(dn + " Dashboard");
    $main.html('<div style="padding:24px;color:var(--text-muted);">Loading ' + esc(dn) + ' dashboard…</div>');
    frappe.call({
      method: "frappe.desk.form.load.getdoc",
      args: { doctype: "Dashboard", name: dn },
      type: "GET",
      callback: function(r) {
        var doc = (r.docs && r.docs[0]) || (r.message && r.message.docs && r.message.docs[0]) || null;
        if (!doc) {
          $main.html('<div style="padding:24px;color:var(--text-muted);">Dashboard <b>' + esc(dn) + '</b> not found.</div>');
          return;
        }
        var cards = doc.cards || [];
        var charts = doc.charts || [];
        var cardHtml = cards.map(function(c, idx) {
          return '<div style="border:1px solid var(--border-color);border-radius:12px;background:var(--card-bg);padding:16px 18px;">'
            + '<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">' + esc(c.card) + '</div>'
            + '<div class="js-nc-' + idx + '" style="font-size:22px;font-weight:700;color:var(--text-color);">…</div></div>';
        }).join("");
        var chartHtml = charts.map(function(c, idx) {
          var span = c.width === "Full" ? "grid-column:1 / -1;" : "";
          return '<div style="' + span + 'border:1px solid var(--border-color);border-radius:12px;background:var(--card-bg);padding:16px 18px;">'
            + '<div style="font-weight:600;font-size:14px;margin-bottom:10px;color:var(--text-color);">' + esc(c.chart) + '</div>'
            + '<div class="js-ch-' + idx + '" style="min-height:110px;color:var(--text-muted);font-size:12px;">Loading chart…</div></div>';
        }).join("");
        var links = dn === "Asset"
          ? [['Assets','/desk/asset'],['Asset Categories','/desk/asset-category'],['Asset Movements','/desk/asset-movement'],['Asset Repairs','/desk/asset-repair'],['Fixed Asset Register','/desk/query-report/Fixed%20Asset%20Register']]
          : [['Sales Invoices','/desk/sales-invoice'],['Purchase Invoices','/desk/purchase-invoice'],['Payment Entries','/desk/payment-entry'],['Bank Accounts','/desk/bank-account'],['General Ledger','/desk/query-report/General%20Ledger']];
        var linkHtml = links.map(function(l) {
          return '<a href="' + l[1] + '" class="btn btn-default btn-sm" style="margin:0 8px 8px 0;">' + esc(l[0]) + ' &#8599;</a>';
        }).join("");
        $main.html('<div style="padding:18px 22px 40px;max-width:1180px;margin:0 auto;">'
          + '<div style="margin-bottom:14px;">' + linkHtml + '</div>'
          + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:18px;">' + cardHtml + '</div>'
          + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:16px;">' + chartHtml + '</div></div>');

        cards.forEach(function(c, idx) {
          frappe.call({
            method: "frappe.desk.doctype.number_card.number_card.get_result",
            args: { doc: JSON.stringify({ name: c.card, label: c.card, document_type: dn === "Asset" ? "Asset" : "" }) },
            type: "GET",
            callback: function(nr) {
              var v = nr.message;
              var isCount = /total assets|new assets/i.test(c.card);
              $main.find(".js-nc-" + idx).text(isCount ? String(v == null ? 0 : v) : fmtINR(v));
            }
          });
        });
        charts.forEach(function(c, idx) {
          frappe.call({
            method: "frappe.desk.doctype.dashboard_chart.dashboard_chart.get",
            args: { chart_name: c.chart },
            type: "GET",
            callback: function(cr) {
              var $box = $main.find(".js-ch-" + idx).empty();
              var data = cr.message || {};
              $box.html(renderBars(data));
            }
          });
        });
      }
    });
  };
  $(wrapper).on("show", load);
  load();
};
`;
    const script = isHome ? homeScript : (isAssets ? assetsScript : (isDashView ? dashViewScript : (isPermMgr ? permScript : '')));
    return {
      docs: [{
        doctype: 'Page',
        name,
        page_name: name,
        title: name,
        module: isAssets ? 'Assets' : 'Setup',
        standard: 'Yes',
        script,
        style: '',
        content: '',
        _dynamic_page: 1,
      }],
      _dynamic_page: 1,
    };
  },
  'frappe.desk.desktop.get_desktop_page': async (a) => {
    const pageObj = parse(a.page, { name: 'Home' });
    const name = pageObj?.name || 'Home';
    if (name === 'Assets') return { message: await getAssetsWorkspaceData() };
    return { message: await getHomeWorkspaceData() };
  },
  'frappe.desk.desktop.update_onboarding_step': () => ({ message: 'ok' }),

  // Desk runtime utilities (route history, likes, cache clear, max file size, google picker, dock layers)
  'frappe.desk.doctype.route_history.route_history.deferred_insert': () => ({ message: 'ok' }),
  'frappe.desk.like.toggle_like': async (a) =>
    ({ message: await toggleLike(a.doctype, a.name, a.add, 'Administrator') }),
  'frappe.desk.doctype.kanban_board.kanban_board.get_kanban_boards': () => ({ message: [] }),
  'frappe.desk.doctype.event.event.get_events': async (a) => {
    const rows = await list('Event');
    const start = a.start ? String(a.start).slice(0, 10) : '';
    const end = a.end ? String(a.end).slice(0, 10) : '';
    const filtered = rows.filter((ev) => {
      if (ev.status === 'Cancelled') return false;
      if (!start && !end) return true;
      const evStart = String(ev.starts_on || '').slice(0, 10);
      const evEnd = String(ev.ends_on || evStart).slice(0, 10);
      if (!evStart) return false;
      if (start && evEnd < start) return false;
      if (end && evStart > end) return false;
      return true;
    }).map((ev) => ({
      name: ev.name,
      subject: ev.subject || ev.name,
      starts_on: ev.starts_on || '',
      ends_on: ev.ends_on || ev.starts_on || '',
      all_day: Number(ev.all_day || 0),
      status: ev.status || 'Open',
      event_category: ev.event_category || 'Event',
      event_type: ev.event_type || 'Private',
      description: ev.description || '',
      color: ev.color || null,
    }));
    return { message: filtered };
  },
  'frappe.flow.chat': async (a) => ({ message: await handleFlowChat(a.message || a.prompt || a.query || '') }),
  'frappe.desk.doctype.tag.tag.get_tags': async () => ({ message: (await list('Tag')).map((t) => t.name) }),
  'frappe.desk.doctype.tag.tag.get_tag_colors': () => ({ message: {} }),
  'frappe.desk.doctype.tag.tag.get_tags_list_for_awesomebar': async () => ({ message: (await list('Tag')).map((t) => t.name) }),
  'frappe.desk.doctype.tag.tag.get_documents_for_tag': () => ({ message: [] }),
  'frappe.desk.doctype.tag.tag.add_tags': async (a) => {
    const names = parse(a.docs, []);
    const tag = String(a.tags || '').trim();
    if (tag) {
      try { await save({ doctype: 'Tag', __islocal: 1, name: tag, description: '' }); } catch {}
    }
    return { message: names };
  },
  'frappe.desk.doctype.tag.tag.add_tag': async (a) => {
    const tag = String(a.tag || '').trim();
    if (tag) {
      try { await save({ doctype: 'Tag', __islocal: 1, name: tag, description: '' }); } catch {}
    }
    return { message: tag };
  },
  'frappe.desk.doctype.tag.tag.remove_tag': () => ({ message: 'ok' }),
  'frappe.core.api.file.get_max_file_size': () => ({ message: 26214400 }),
  'frappe.integrations.doctype.google_settings.google_settings.get_file_picker_settings': () => ({ message: {} }),
  'frappe.sessions.clear': () => ({ message: 'Cache cleared' }),
  'frappe.desk.doctype.dock.dock.get_app_dock_layer': async (a) => {
    const appName = a.app || 'erpnext';
    const m = desk.match(/(frappe\.boot\s*=\s*)(\{[\s\S]*?\})(;\s*(?:<\/script>|frappe\.))/);
    const boot = m ? JSON.parse(m[2]) : {};
    const saved = await getUserSettings(`Dock:app:${appName}`);
    const items = Array.isArray(saved.items) ? saved.items : (boot.dock?.[appName] || []);
    return { message: { items, is_custom: Boolean(saved.items) } };
  },
  'frappe.desk.doctype.dock.dock.save_app_dock': async (a) => {
    const appName = a.app || 'erpnext';
    const items = parse(a.items, []);
    await saveUserSettings(`Dock:app:${appName}`, { items });
    return { message: items };
  },
  'frappe.desk.doctype.dock.dock.get_user_dock_layer': async (a) => {
    const appName = a.app || 'erpnext';
    const m = desk.match(/(frappe\.boot\s*=\s*)(\{[\s\S]*?\})(;\s*(?:<\/script>|frappe\.))/);
    const boot = m ? JSON.parse(m[2]) : {};
    const saved = await getUserSettings(`Dock:user:${appName}`);
    const items = Array.isArray(saved.items) ? saved.items : (boot.dock?.[appName] || []);
    return { message: { items, is_custom: Boolean(saved.items) } };
  },
  'frappe.desk.doctype.dock.dock.save_user_dock': async (a) => {
    const appName = a.app || 'erpnext';
    const items = parse(a.items, []);
    await saveUserSettings(`Dock:user:${appName}`, { items });
    return { message: items };
  },
  'frappe.desk.doctype.dock.dock.get_site_dock_layer': async (a) => {
    const appName = a.app || 'erpnext';
    const m = desk.match(/(frappe\.boot\s*=\s*)(\{[\s\S]*?\})(;\s*(?:<\/script>|frappe\.))/);
    const boot = m ? JSON.parse(m[2]) : {};
    const saved = await getUserSettings(`Dock:site:${appName}`);
    const items = Array.isArray(saved.items) ? saved.items : (boot.dock?.[appName] || []);
    return { message: { items, is_custom: Boolean(saved.items) } };
  },
  'frappe.desk.doctype.dock.dock.save_site_dock': async (a) => {
    const appName = a.app || 'erpnext';
    const items = parse(a.items, []);
    await saveUserSettings(`Dock:site:${appName}`, { items });
    return { message: items };
  },
  'frappe.desk.doctype.dock.dock.reset_dock_for_everyone': async (a) => {
    const appName = a.app || 'erpnext';
    await saveUserSettings(`Dock:site:${appName}`, {});
    return { message: 'ok' };
  },
  // Custom sidebar & desktop layout endpoints (/desk & sidebar manager)
  'frappe.desk.doctype.custom_sidebar.custom_sidebar.get_sidebar_layer': async (a) => {
    const layer = a.layer || 'user';
    const module = a.module || a.sidebar || 'Setup';
    const m = desk.match(/(frappe\.boot\s*=\s*)(\{[\s\S]*?\})(;\s*(?:<\/script>|frappe\.))/);
    const boot = m ? JSON.parse(m[2]) : {};
    const saved = await getUserSettings(`Sidebar:${layer}:${module}`);
    const base = boot.module_sidebars?.[module];
    const items = Array.isArray(saved.items)
      ? saved.items
      : (Array.isArray(base) ? base : (base?.items || []));
    return { message: { items, is_custom: Boolean(saved.items) } };
  },
  'frappe.desk.doctype.custom_sidebar.custom_sidebar.save_sidebar_customization': async (a) => {
    const module = a.module || a.sidebar || 'Setup';
    const items = parse(a.items, []);
    await saveUserSettings(`Sidebar:user:${module}`, { items });
    return { message: items };
  },
  'frappe.desk.doctype.custom_sidebar.custom_sidebar.reset_user_sidebar': async (a) => {
    const module = a.module || a.sidebar || 'Setup';
    await saveUserSettings(`Sidebar:user:${module}`, {});
    return { message: 'ok' };
  },
  'frappe.desk.doctype.custom_sidebar.custom_sidebar.save_site_sidebar': async (a) => {
    const module = a.module || a.sidebar || 'Setup';
    const items = parse(a.items, []);
    await saveUserSettings(`Sidebar:site:${module}`, { items });
    return { message: items };
  },
  'frappe.desk.doctype.custom_sidebar.custom_sidebar.reset_site_sidebar': async (a) => {
    const module = a.module || a.sidebar || 'Setup';
    await saveUserSettings(`Sidebar:site:${module}`, {});
    return { message: 'ok' };
  },
  'frappe.desk.doctype.custom_sidebar.custom_sidebar.reset_to_standard': async (a) => {
    const module = a.module || a.sidebar || 'Setup';
    await saveUserSettings(`Sidebar:user:${module}`, {});
    await saveUserSettings(`Sidebar:site:${module}`, {});
    return { message: 'ok' };
  },
  'frappe.desk.doctype.desktop_layout.desktop_layout.save_layout': async (a) => {
    await saveUserSettings('DesktopLayout', parse(a.layout, {}));
    return { message: 'ok' };
  },
  'frappe.desk.doctype.desktop_layout.desktop_layout.delete_layout': async () => {
    await saveUserSettings('DesktopLayout', {});
    return { message: 'ok' };
  },

  'frappe.desk.search.get_link_title': async (a) => {
    try {
      const doc = await get(a.doctype, a.docname);
      const dt = meta[a.doctype]?.docs?.[0];
      const titleField = dt?.title_field;
      const title = (titleField && doc[titleField]) || doc.full_name || doc.asset_name || doc.customer_name || doc.supplier_name || doc.company_name || a.docname;
      return { message: String(title || a.docname) };
    } catch {
      return { message: a.docname || '' };
    }
  },
  // Link search & misc Desk endpoints
  'frappe.desk.search.search_link': async (a) => {
    if (a.doctype === 'Asset') {
      const assets = await getAssetNames();
      const q = String(a.txt ?? '').toLowerCase();
      return {
        message: assets.filter((x) => x.value.toLowerCase().includes(q) || x.description.toLowerCase().includes(q)),
      };
    }
    const pool = await getDynamicLinks(a.doctype);
    return {
      message: pool
        .filter((v) => v.toLowerCase().includes(String(a.txt ?? '').toLowerCase()))
        .map((value) => ({ value, description: '' })),
    };
  },
  'frappe.client.validate_link_and_fetch': async (a) => {
    if (a.doctype === 'Asset') {
      const assets = await getAssetNames();
      const hit = assets.find((x) => x.value === a.docname);
      return { message: hit ? { name: hit.value, asset_name: hit.description } : {} };
    }
    const pool = await getDynamicLinks(a.doctype);
    return { message: pool.includes(a.docname) ? { name: a.docname } : {} };
  },
  'frappe.desk.notifications.get_open_count': () =>
    ({ message: { count: { external_links_found: [], internal_links_found: [] } } }),
  'frappe.desk.doctype.notification_log.notification_log.get_notification_logs': () =>
    ({ message: { notification_logs: [], user_info: {} } }),
};

export const app = express();
app.use(express.json({ limit: '1mb' }), express.urlencoded({ extended: false, limit: '1mb' }));
// Vercel serves public/ itself; this covers running locally.
app.use('/assets', express.static(fileURLToPath(new URL('../public/assets', import.meta.url))));

app.get('/login', (req, res) => res.type('html').send(loginPage));
app.post(['/login', '/api/method/login'], login);
app.get('/', (req, res) => {
  if (!loggedIn(req)) return res.redirect('/login');
  return res.redirect('/desk/setup/home');
});
app.get('/banking', (req, res) => {
  if (!loggedIn(req)) return res.redirect('/login');
  return res.redirect('/desk/bank-account');
});
app.get('/desk{/*path}', async (req, res) => {
  if (!loggedIn(req)) return res.redirect('/login');
  res.type('html').send(await renderDesk());
});

// Zero-dependency multipart/form-data parser for Frappe's upload_file endpoint.
function parseMultipart(buffer, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
  if (!m) return { fields: {}, file: null };
  const boundary = Buffer.from(`--${m[1] || m[2]}`);
  const fields = {};
  let file = null;
  let start = buffer.indexOf(boundary);
  while (start !== -1) {
    start += boundary.length;
    if (buffer.subarray(start, start + 2).toString() === '--') break;
    if (buffer.subarray(start, start + 2).toString() === '\r\n') start += 2;
    const next = buffer.indexOf(boundary, start);
    if (next === -1) break;
    let part = buffer.subarray(start, next);
    if (part.subarray(part.length - 2).toString() === '\r\n') part = part.subarray(0, part.length - 2);
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd === -1) { start = next; continue; }
    const headerStr = part.subarray(0, headerEnd).toString('utf8');
    const body = part.subarray(headerEnd + 4);
    const nameMatch = /name="([^"]+)"/i.exec(headerStr);
    const fileMatch = /filename="([^"]*)"/i.exec(headerStr);
    const typeMatch = /Content-Type:\s*([^\r\n;]+)/i.exec(headerStr);
    if (nameMatch) {
      if (fileMatch && fileMatch[1]) {
        file = {
          filename: fileMatch[1],
          contentType: typeMatch?.[1]?.trim() || 'application/octet-stream',
          data: body,
        };
      } else {
        fields[nameMatch[1]] = body.toString('utf8');
      }
    }
    start = next;
  }
  return { fields, file };
}

app.post('/api/method/upload_file', express.raw({ type: 'multipart/form-data', limit: '10mb' }), async (req, res) => {
  if (!loggedIn(req)) return res.status(403).json({ exc_type: 'PermissionError', session_expired: 1 });
  await init();
  const isMultipart = String(req.headers['content-type'] || '').toLowerCase().includes('multipart/form-data');
  const { fields, file } = isMultipart
    ? parseMultipart(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), req.headers['content-type'])
    : { fields: req.body || {}, file: null };

  const id = randomUUID().slice(0, 10);
  if (file) {
    const safeName = file.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileUrl = `/files/${id}-${safeName}`;
    const doc = {
      doctype: 'File',
      name: id,
      file_name: file.filename,
      file_url: fileUrl,
      file_size: file.data.length,
      content_type: file.contentType,
      is_private: Number(fields.is_private || 0),
      folder: fields.folder || 'Home',
      attached_to_doctype: fields.doctype || null,
      attached_to_name: fields.docname || null,
      attached_to_field: fields.fieldname || null,
      content_base64: file.data.toString('base64'),
    };
    await db.query(
      'INSERT INTO docs (doctype,name,data) VALUES ($1,$2,$3)',
      ['File', `${id}-${safeName}`, doc],
    );
    const { content_base64: _omit, ...publicDoc } = doc;
    return res.json({ message: publicDoc });
  }
  if (fields.file_url) {
    return res.json({
      message: {
        doctype: 'File',
        name: id,
        file_name: fields.file_name || fields.file_url.split('/').pop() || 'file',
        file_url: fields.file_url,
        is_private: Number(fields.is_private || 0),
        folder: fields.folder || 'Home',
      },
    });
  }
  return res.status(400).json({ exc_type: 'ValidationError', _server_messages: JSON.stringify([JSON.stringify({ message: 'No file received' })]) });
});

app.get('/api/cache/status', async (req, res) => {
  if (!loggedIn(req)) return res.status(403).json({ exc_type: 'PermissionError', session_expired: 1 });
  res.json(await getCacheStatus());
});

app.post('/api/cache/flush', async (req, res) => {
  if (!loggedIn(req)) return res.status(403).json({ exc_type: 'PermissionError', session_expired: 1 });
  const cleared = await cacheFlush();
  res.json({ ok: true, cleared });
});

app.get('/files/:fileKey', async (req, res) => {
  if (!loggedIn(req)) return res.status(403).send('Forbidden');
  await init();
  const { rows } = await db.query("SELECT data FROM docs WHERE doctype='File' AND name=$1", [req.params.fileKey]);
  if (!rows.length) return res.status(404).send('File not found');
  const f = rows[0].data;
  res.setHeader('Content-Type', f.content_type || 'application/octet-stream');
  res.send(Buffer.from(f.content_base64 || '', 'base64'));
});

// app.all, because the list screen uses the HTTP QUERY method.
app.all('/api/method/:method', async (req, res) => {
  if (!loggedIn(req)) return res.status(403).json({ exc_type: 'PermissionError', session_expired: 1 });
  const name = req.params.method;
  if (name === 'logout') {
    for (const c of ['sid', 'user_id', 'full_name', 'system_user']) res.clearCookie(c);
    return res.json({});
  }
  if (!Object.hasOwn(methods, name)) throw new Problem(`Not ported to Node yet: ${name}`, 404);
  await init();
  res.json(await methods[name]({ ...req.query, ...req.body }));
});

app.use((err, req, res, next) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  const message = status >= 500 ? 'Server error' : err.message;
  res.status(status).json({ exc_type: err.type, _server_messages: JSON.stringify([JSON.stringify({ message })]) });
});
