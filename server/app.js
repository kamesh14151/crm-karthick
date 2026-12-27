// Answers the requests ERPNext's own screens make.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { init } from './db.js';
import { login, loggedIn } from './auth.js';
import { docinfo, meta, links, known, get, save, remove, list, column, Problem } from './docs.js';

const page = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8');
const desk = page('desk.html');
const loginPage = page('login.html');
const parse = (v, fallback) => (v === undefined || v === '' ? fallback : JSON.parse(v));
const users = { Administrator: { name: 'Administrator', fullname: 'Administrator' } };

const methods = {
  'frappe.desk.form.load.getdoctype': (a) => (known(a.doctype), meta[a.doctype]),
  'frappe.desk.form.load.getdoc': async (a) =>
    a.name === 'new' ? { message: [] } : { docs: [await get(a.doctype, a.name)], docinfo },
  'frappe.desk.form.save.savedocs': async (a) => {
    const input = parse(a.doc);
    const doc = await save(input);
    return { docs: [{ ...doc, localname: input.name }], docinfo };
  },
  'frappe.client.delete': async (a) => (await remove(a.doctype, [a.name]), {}),
  'frappe.desk.reportview.delete_items': async (a) => (await remove(a.doctype, parse(a.items, [])), { message: [] }),
  'frappe.desk.reportview.get': async (a) => {
    const keys = [...parse(a.fields, []).map(column), '_comment_count'];
    const start = Number(a.start || 0);
    const rows = await list(a.doctype, { filters: parse(a.filters, []), orderBy: a.order_by });
    const values = rows.slice(start, start + Number(a.page_length || 20)).map((d) => keys.map((k) => d[k] ?? null));
    return { message: values.length ? { keys, values, user_info: users } : [] };
  },
  'frappe.desk.reportview.get_count': async (a) =>
    ({ message: (await list(a.doctype, { filters: parse(a.filters, []) })).length }),
  'frappe.desk.reportview.get_list': () => ({ message: [] }),
  'frappe.desk.listview.get_list_settings': () => ({}),
  'frappe.model.utils.user_settings.save': (a) => ({ message: parse(a.user_settings, {}) }),
  'frappe.desk.search.search_link': (a) => ({
    message: (Object.hasOwn(links, a.doctype) ? links[a.doctype] : [])
      .filter((v) => v.toLowerCase().includes(String(a.txt ?? '').toLowerCase()))
      .map((value) => ({ value, description: '' })),
  }),
  'frappe.client.validate_link_and_fetch': (a) =>
    ({ message: links[a.doctype]?.includes(a.docname) ? { name: a.docname } : {} }),
  'frappe.desk.notifications.get_open_count': () =>
    ({ message: { count: { external_links_found: [], internal_links_found: [] } } }),
  'frappe.desk.doctype.notification_log.notification_log.get_notification_logs': () =>
    ({ message: { notification_logs: [], user_info: {} } }),
  'frappe.core.doctype.session_default_settings.session_default_settings.get_session_default_values': () =>
    ({ message: '[]' }),
};

export const app = express();
app.use(express.json({ limit: '1mb' }), express.urlencoded({ extended: false, limit: '1mb' }));
// Vercel serves public/ itself; this covers running locally.
app.use('/assets', express.static(fileURLToPath(new URL('../public/assets', import.meta.url))));

app.get('/login', (req, res) => res.type('html').send(loginPage));
app.post(['/login', '/api/method/login'], login);
app.get(['/', '/desk{/*path}'], (req, res) => {
  if (!loggedIn(req)) return res.redirect('/login');
  res.type('html').send(desk);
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
