/* The in-memory MongoDB fake the endpoint tests swap in for api/_lib/mongo.js
 * (scripts/security-test.mjs, scripts/pipeline-test.mjs). Plain ESM source,
 * copied into the temp api/ tree, never imported from here directly. */
import crypto from 'node:crypto';
/* Real MongoDB refuses a projection that names a path and a path inside it ("Path collision at portal.code.version"):
 * the whole read fails. The fake refuses it the same way, so a test catches it before production does. */
function projectionGuard(p) {
  if (!p || typeof p !== 'object') return;
  const keys = Object.keys(p);
  for (const k of keys) for (const o of keys) if (o !== k && o.startsWith(k + '.')) throw new Error(`Path collision at ${o} remaining portion ${o.slice(k.length + 1)}`);
}
export const _stores = {};
export const _log = [];
export const _reset = () => { for (const k of Object.keys(_stores)) delete _stores[k]; _log.length = 0; };
const store = (n) => (_stores[n] = _stores[n] || []);
const isPlain = (v) => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof RegExp) && v.constructor && (v.constructor.name === 'Object');
const norm = (v) => (v instanceof Date ? v.getTime() : (v && typeof v === 'object' && typeof v.toHexString === 'function') ? v.toHexString() : v);
/* A dotted path walks into an array the way MongoDB does: 'directions.id'
 * on { directions: [{ id }] } is every element's id, and cmp() then asks
 * whether any of them matches. */
const getPath = (o, k) => k.split('.').reduce((x, p) => { if (x == null) return undefined; if (Array.isArray(x) && !/^\d+$/.test(p)) return x.map(e => (e == null ? undefined : e[p])); return x[p]; }, o);
function setPath(o, k, v) { const parts = k.split('.'); let cur = o; for (let i = 0; i < parts.length - 1; i++) { cur[parts[i]] = cur[parts[i]] || {}; cur = cur[parts[i]]; } cur[parts[parts.length - 1]] = v; }
function delPath(o, k) { const parts = k.split('.'); let cur = o; for (let i = 0; i < parts.length - 1; i++) { if (!cur[parts[i]]) return; cur = cur[parts[i]]; } delete cur[parts[parts.length - 1]]; }
/* Two arrays are the same to MongoDB only when every value is, in the same order, and a document inside one only when its keys are
 * the same in the same order. A write that asks for the list it read (api/_lib/listWrite.js) rests on exactly that. */
function same(a, b) {
  const x = norm(a), y = norm(b);
  if (Array.isArray(x) || Array.isArray(y)) return Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((v, i) => same(v, y[i]));
  if (isPlain(x) && isPlain(y)) { const kx = Object.keys(x), ky = Object.keys(y); return kx.length === ky.length && kx.every((k, i) => k === ky[i] && same(x[k], y[k])); }
  return x === y || (x == null && y == null);
}
/* A read is a copy, as it is from MongoDB: two requests at once each hold what they read, not what the other has written since. */
const copy = (v) => (Array.isArray(v) ? v.map(copy) : isPlain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);
function cmp(actual, v) {
  const a = norm(actual), b = norm(v);
  if (Array.isArray(v)) return Array.isArray(actual) && (same(actual, v) || actual.some(x => same(x, v)));
  if (v instanceof RegExp) return v.test(String(actual ?? ''));
  if (isPlain(v)) {
    for (const [op, arg] of Object.entries(v)) {
      if (op === '$ne') { if (String(a) === String(norm(arg))) return false; continue; }
      if (op === '$in') { if (!arg.some(x => String(norm(x)) === String(a))) return false; continue; }
      if (op === '$nin') { if (arg.some(x => String(norm(x)) === String(a))) return false; continue; }
      if (op === '$exists') { if ((actual !== undefined) !== !!arg) return false; continue; }
      if (op === '$gt') { if (!(a > norm(arg))) return false; continue; }
      if (op === '$gte') { if (!(a >= norm(arg))) return false; continue; }
      if (op === '$lt') { if (!(a < norm(arg))) return false; continue; }
      if (op === '$lte') { if (!(a <= norm(arg))) return false; continue; }
      if (op === '$regex') { if (!new RegExp(arg, v.$options || '').test(String(actual ?? ''))) return false; continue; }
      if (op.startsWith('$')) throw new Error('fake mongo: unsupported operator ' + op);
      // a plain sub-document: exact match on its keys
      return JSON.stringify(actual) === JSON.stringify(v);
    }
    return true;
  }
  if (Array.isArray(actual)) return actual.some(x => String(norm(x)) === String(b));
  return String(a) === String(b);
}
/* Every value a dotted path reaches, walking into arrays the way Mongo does ('invoices.id' is each line's id). */
function getPathAll(o, k) {
  let vals = [o];
  for (const part of k.split('.')) {
    const next = [];
    for (const v of vals) { if (Array.isArray(v)) { for (const e of v) if (e && typeof e === 'object') next.push(e[part]); } else if (v && typeof v === 'object') next.push(v[part]); }
    vals = next;
  }
  return vals;
}
function matches(doc, filter) {
  return Object.entries(filter || {}).every(([k, v]) => {
    if (k === '$or') return v.some(f => matches(doc, f));
    if (k === '$and') return v.every(f => matches(doc, f));
    if (k.startsWith('$')) throw new Error('fake mongo: unsupported top level ' + k);
    const direct = getPath(doc, k);
    if (direct !== undefined || !k.includes('.')) return cmp(direct, v);
    const all = getPathAll(doc, k);
    return all.length ? all.some(x => cmp(x, v)) : cmp(undefined, v); // a path that leads nowhere is a missing field
  });
}
/* The positional operator: 'invoices.$.number' writes the element the filter's 'invoices.id' matched. */
function positional(doc, update, filter) {
  const out = {};
  for (const [op, fields] of Object.entries(update)) {
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) { out[op] = fields; continue; }
    out[op] = {};
    for (const [k, v] of Object.entries(fields)) {
      if (!k.includes('.$.')) { out[op][k] = v; continue; }
      const [prefix, rest] = k.split('.$.');
      const arr = getPath(doc, prefix);
      const fk = Object.keys(filter || {}).find(x => x.startsWith(`${prefix}.`) && !x.includes('$'));
      const field = fk ? fk.slice(prefix.length + 1) : '';
      const idx = Array.isArray(arr) && fk ? arr.findIndex(e => e && typeof e === 'object' && cmp(e[field], filter[fk])) : -1;
      if (idx >= 0) out[op][`${prefix}.${idx}.${rest}`] = v;
    }
  }
  return out;
}
function applyUpdate(doc, update) {
  for (const [k, v] of Object.entries(update.$set || {})) setPath(doc, k, v);
  for (const [k, v] of Object.entries(update.$inc || {})) setPath(doc, k, (Number(getPath(doc, k)) || 0) + v);
  for (const k of Object.keys(update.$unset || {})) delPath(doc, k);
  for (const [k, v] of Object.entries(update.$pull || {})) { const cur = getPath(doc, k); if (Array.isArray(cur)) setPath(doc, k, cur.filter(x => (isPlain(v) ? !cmp(x, v) : String(x) !== String(v)))); }
  for (const [k, v] of Object.entries(update.$push || {})) {
    const cur = getPath(doc, k); const arr = Array.isArray(cur) ? cur : [];
    const items = v && typeof v === 'object' && '$each' in v ? v.$each : [v];
    let next = [...arr, ...items];
    if (v && typeof v === 'object' && typeof v.$slice === 'number') next = v.$slice < 0 ? next.slice(v.$slice) : next.slice(0, v.$slice);
    setPath(doc, k, next);
  }
}
function collection(name) {
  const list = store(name);
  const rec = (op, filter, update) => _log.push({ collection: name, op, filter, update });
  const cursor = (items) => {
    let out = [...items]; let proj = null;
    const api = {
      sort(spec) { const keys = Object.keys(spec || {}); out.sort((a, b) => { for (const k of keys) { const x = String(norm(getPath(a, k)) ?? ''); const y = String(norm(getPath(b, k)) ?? ''); if (x !== y) return (x < y ? -1 : 1) * (spec[k] < 0 ? -1 : 1); } return 0; }); return api; },
      limit(n) { out = out.slice(0, n); return api; },
      project(p) { proj = p; return api; },
      async toArray() { if (!proj) return out.map(copy); const drop = Object.values(proj).every(v => !v); return out.map(d => copy(Object.fromEntries(Object.entries(d).filter(([k]) => (drop ? !(k in proj) : (k === '_id' || proj[k])))))); },
    };
    return api;
  };
  return {
    async findOne(filter, opts) { rec('findOne', filter); projectionGuard(opts?.projection); return copy(list.find(d => matches(d, filter)) || null); },
    find(filter, opts) { rec('find', filter); projectionGuard(opts?.projection); const c = cursor(list.filter(d => matches(d, filter))); if (opts?.projection) c.project(opts.projection); return c; },
    async countDocuments(filter) { rec('count', filter); return list.filter(d => matches(d, filter || {})).length; },
    aggregate() { return { async toArray() { return []; } }; },
    async createIndex() { return 'ok'; },
    async insertOne(doc) { rec('insertOne', null, doc); const d = { _id: doc._id || crypto.randomBytes(12).toString('hex'), ...doc }; list.push(d); return { insertedId: d._id }; },
    async insertMany(docs) { for (const d of docs) await this.insertOne(d); return { insertedCount: docs.length }; },
    _update(filter, update, opts) {
      rec('updateOne', filter, update);
      let doc = list.find(d => matches(d, filter));
      /* An upsert whose _id is there but whose other conditions are not is the duplicate key error, never a second document. */
      if (!doc && opts?.upsert && filter._id !== undefined && list.some(d => cmp(d._id, filter._id))) throw Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
      if (!doc && opts?.upsert) { doc = { _id: filter._id }; for (const [k, v] of Object.entries(update.$setOnInsert || {})) setPath(doc, k, v); list.push(doc); }
      if (!doc) return { matchedCount: 0, modifiedCount: 0 };
      applyUpdate(doc, positional(doc, update, filter)); return { matchedCount: 1, modifiedCount: 1 };
    },
    async updateOne(filter, update, opts) { return this._update(filter, update, opts); },
    async updateMany(filter, update) { rec('updateMany', filter, update); let n = 0; for (const d of list) if (matches(d, filter)) { applyUpdate(d, update); n++; } return { matchedCount: n, modifiedCount: n }; },
    /* Atomic like the real thing: the write and the read happen in one tick, so concurrent callers each see their own count ($inc). */
    async findOneAndUpdate(filter, update, opts) { this._update(filter, update, opts); const hit = list.find(d => matches(d, filter)) || null; let value = hit; try { value = hit ? structuredClone(hit) : null; } catch { value = hit; } return { value }; },
    async deleteOne(filter) { rec('deleteOne', filter); const i = list.findIndex(d => matches(d, filter)); if (i >= 0) list.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
    async deleteMany(filter) { rec('deleteMany', filter); const before = list.length; for (let i = list.length - 1; i >= 0; i--) if (matches(list[i], filter)) list.splice(i, 1); return { deletedCount: before - list.length }; },
  };
}
export async function getDb() { return { collection }; }
