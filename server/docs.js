// Stores records in Postgres and applies the rules ERPNext's form definitions declare.
import { readFileSync } from 'node:fs';
import { db } from './db.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../fixtures/${f}`, import.meta.url)));
export const docinfo = read('docinfo.json');
export const meta = { Vehicle: read('Vehicle.json'), Driver: read('Driver.json') };
const def = (doctype) => meta[doctype]?.docs.find((d) => d.name === doctype);

// The only linked records that exist here.
export const links = {
  UOM: ['Litre', 'Nos', 'Kg', 'Unit'],
  Company: [process.env.COMPANY_NAME || 'Demo Transport'],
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

const now = () =>
  new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }) + `.${String(Date.now() % 1000).padStart(3, '0')}000`;

function clean(field, value) {
  const label = field.label || field.fieldname;
  if (value === undefined || value === null || value === '') {
    if (field.reqd) throw new Problem(`${label} is required`);
    return null;
  }
  if (['Int', 'Currency', 'Float', 'Check'].includes(field.fieldtype)) {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new Problem(`${label} must be a number`);
    return field.fieldtype === 'Int' ? Math.trunc(n) : n;
  }
  if (field.fieldtype === 'Table') {
    if (Array.isArray(value) && value.length === 0) return [];
    throw new Problem(`${label} is not ported to Node yet`);
  }
  if (field.fieldtype === 'Select' && !field.options.split('\n').includes(value)) {
    throw new Problem(`${label} has an invalid value`);
  }
  if (field.fieldtype === 'Date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Problem(`${label} is not a date`);
  if (field.fieldtype === 'Link' && !links[field.options]?.includes(value)) {
    throw new Problem(`Could not find ${label}: ${value}`);
  }
  return String(value);
}

const SKIP = ['Section Break', 'Column Break', 'Tab Break', 'HTML', 'Button'];

export async function get(doctype, name) {
  known(doctype);
  const { rows } = await db.query('SELECT data FROM docs WHERE doctype=$1 AND name=$2', [doctype, name]);
  if (!rows.length) throw new Problem(`${doctype} ${name} not found`, 404, 'DoesNotExistError');
  return rows[0].data;
}

export async function save(input) {
  const dt = known(input.doctype);
  const isNew = Boolean(input.__islocal);
  const old = isNew ? null : await get(dt.name, input.name);
  const data = {};
  for (const f of dt.fields) if (!SKIP.includes(f.fieldtype)) data[f.fieldname] = clean(f, input[f.fieldname]);

  let name = old?.name;
  if (isNew && dt.name === 'Vehicle') name = data.license_plate.trim();
  if (isNew && dt.name === 'Driver') {
    const { rows } = await db.query("SELECT nextval('driver_no') AS n");
    name = `HR-DRI-${now().slice(0, 4)}-${String(rows[0].n).padStart(5, '0')}`;
  }
  if (old && dt.name === 'Vehicle' && data.license_plate !== old.license_plate) {
    throw new Problem('License Plate cannot be changed');
  }
  const stamp = now();
  const doc = {
    ...data, doctype: dt.name, name, docstatus: 0, idx: 0,
    owner: old?.owner ?? 'Administrator', creation: old?.creation ?? stamp,
    modified: stamp, modified_by: 'Administrator',
  };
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
  return doc;
}

export const remove = async (doctype, names) => {
  known(doctype);
  await db.query('DELETE FROM docs WHERE doctype=$1 AND name = ANY($2)', [doctype, names]);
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
  known(doctype);
  const { rows } = await db.query('SELECT data FROM docs WHERE doctype=$1', [doctype]);
  const conditions = filters.map((f) => (f.length >= 4 ? f.slice(1) : f));
  const [key, direction] = String(orderBy).split(',')[0].replace(/`/g, '').split('.').pop().split(' ');
  const sign = direction?.toLowerCase() === 'asc' ? 1 : -1;
  return rows
    .map((r) => r.data)
    .filter((d) => conditions.every((c) => matches(d, c)))
    .sort((a, b) => sign * String(a[key] ?? '').localeCompare(String(b[key] ?? ''), 'en', { numeric: true }));
}

export { column };
