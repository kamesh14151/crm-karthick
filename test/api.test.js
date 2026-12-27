// Writes records: point DATABASE_URL at a test database.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../server/app.js';
import { db } from '../server/db.js';

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
after(async () => { server.close(); await db.end(); });
let cookie = '';
const plate = `T${Date.now()}`;

const call = (method, path, body) =>
  fetch(base + path, {
    method, redirect: 'manual',
    headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body && new URLSearchParams(body).toString(),
  });
const vehicle = (extra) => ({
  doc: JSON.stringify({
    doctype: 'Vehicle', __islocal: 1, license_plate: plate, make: 'Tata', model: 'Ace',
    last_odometer: 10, fuel_type: 'Diesel', uom: 'Litre', ...extra,
  }),
});
const save = (extra) => call('POST', '/api/method/frappe.desk.form.save.savedocs', vehicle(extra));

test('needs sign-in', async () => {
  assert.equal((await save()).status, 403);
  assert.equal((await call('GET', '/desk/vehicle')).status, 302);
  assert.equal((await call('POST', '/login', { pwd: 'wrong' })).status, 401);
  const res = await call('POST', '/login', { pwd: process.env.APP_PASSWORD });
  cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  assert.equal(res.status, 200);
});

test('saves, rejects bad input and duplicates, lists and deletes', async () => {
  assert.equal((await save({ make: '' })).status, 417);
  assert.equal((await save()).status, 200);
  assert.equal((await save()).status, 409);
  const list = await call('QUERY', '/api/method/frappe.desk.reportview.get', {
    doctype: 'Vehicle', fields: '["`tabVehicle`.`name`"]', filters: JSON.stringify([['Vehicle', 'name', '=', plate]]),
  });
  assert.equal((await list.json()).message.values[0][0], plate);
  const del = await call('POST', '/api/method/frappe.client.delete', { doctype: 'Vehicle', name: plate });
  assert.equal(del.status, 200);
});
