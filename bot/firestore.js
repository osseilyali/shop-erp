// Firestore over its REST API, signed in as a Google service account (the bot has no browser and no user).
// The service account works outside the security rules, so its key must stay secret: it lives only in the
// Cloudflare secret FIREBASE_SERVICE_ACCOUNT, never in this repository.
import { COLS } from '../core.js';

let TOKEN = null; // {value, exp} kept while this copy of the worker stays warm
let TOKEN_WAIT = null; // one sign-in at a time, even when many queries start together

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlText = s => b64url(new TextEncoder().encode(s));

export function serviceAccount(env){
  const sa = typeof env.FIREBASE_SERVICE_ACCOUNT === 'string' ? JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) : env.FIREBASE_SERVICE_ACCOUNT;
  if (!sa || !sa.client_email || !sa.private_key || !sa.project_id) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing or incomplete');
  return sa;
}

function accessToken(env){
  if (TOKEN && TOKEN.exp > Date.now() + 60000) return Promise.resolve(TOKEN.value);
  if (!TOKEN_WAIT) TOKEN_WAIT = signIn(env).finally(() => { TOKEN_WAIT = null; });
  return TOKEN_WAIT;
}
async function signIn(env){
  const sa = serviceAccount(env), now = Math.floor(Date.now() / 1000);
  const head = b64urlText(JSON.stringify({alg: 'RS256', typ: 'JWT'}));
  const claim = b64urlText(JSON.stringify({iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600}));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claim}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claim}.${b64url(sig)}`
  });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw new Error('Google sign-in for the bot failed: ' + (j.error_description || j.error || res.status));
  TOKEN = {value: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000};
  return TOKEN.value;
}

const base = env => `https://firestore.googleapis.com/v1/projects/${serviceAccount(env).project_id}/databases/(default)/documents`;

// Firestore's typed JSON <-> plain values
export function decode(v){
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return {seconds: Math.floor(Date.parse(v.timestampValue) / 1000), iso: v.timestampValue};
  if ('mapValue' in v) return decodeFields((v.mapValue || {}).fields || {});
  if ('arrayValue' in v) return ((v.arrayValue || {}).values || []).map(decode);
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  return null;
}
export const decodeFields = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, decode(v)]));
export function encode(x){
  if (x === null || x === undefined) return {nullValue: null};
  if (typeof x === 'boolean') return {booleanValue: x};
  if (typeof x === 'number') return Number.isInteger(x) ? {integerValue: String(x)} : {doubleValue: x};
  if (typeof x === 'string') return {stringValue: x};
  if (Array.isArray(x)) return {arrayValue: {values: x.map(encode)}};
  if (typeof x === 'object') return {mapValue: {fields: Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encode(v)]))}};
  return {stringValue: String(x)};
}

async function call(env, path, body){
  const res = await fetch(base(env) + path, {method: 'POST', headers: {authorization: 'Bearer ' + await accessToken(env), 'content-type': 'application/json'}, body: JSON.stringify(body)});
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Firestore ${path} failed (${res.status}): ${j && j.error ? j.error.message : ''}`);
  return j;
}

// All documents of a collection, or only those changed since `since` (an ISO time), exactly like the app's sync.
async function query(env, col, since){
  const q = {from: [{collectionId: col}]};
  if (since) q.where = {fieldFilter: {field: {fieldPath: 'updatedAt'}, op: 'GREATER_THAN_OR_EQUAL', value: {timestampValue: since}}};
  const rows = await call(env, ':runQuery', {structuredQuery: q});
  return (rows || []).filter(r => r.document).map(r => [r.document.name.split('/').pop(), decodeFields(r.document.fields)]);
}

/* A copy of the shop's records, kept in this worker's memory and in Cloudflare's cache between messages.
   Each message only asks Firestore for what changed since the last time (one read per collection when nothing did). */
let MIRROR = null; // {at: ms, cols: {col: {id: doc}}}
const CACHE_KEY = 'https://shop-erp-bot.cache/mirror-v1';
const FRESH_MS = 15000;

async function cacheGet(){
  try { const r = await caches.default.match(CACHE_KEY); return r ? await r.json() : null; } catch { return null; }
}
async function cachePut(m){
  try { await caches.default.put(CACHE_KEY, new Response(JSON.stringify(m), {headers: {'content-type': 'application/json', 'cache-control': 'max-age=604800'}})); } catch {}
}

export async function loadRecords(env, {force = false} = {}){
  if (!MIRROR) MIRROR = await cacheGet();
  if (MIRROR && !force && Date.now() - MIRROR.at < FRESH_MS) return MIRROR.cols;
  const started = Date.now();
  if (!MIRROR){
    const all = await Promise.all(COLS.map(c => query(env, c, null)));
    MIRROR = {at: started, cols: Object.fromEntries(COLS.map((c, i) => [c, Object.fromEntries(all[i])]))};
    await cachePut(MIRROR);
    return MIRROR.cols;
  }
  // two minutes of overlap covers clock differences and writes that were still on their way
  const since = new Date(MIRROR.at - 120000).toISOString();
  const changed = await Promise.all(COLS.map(c => query(env, c, since)));
  let n = 0;
  COLS.forEach((c, i) => { const into = MIRROR.cols[c] || (MIRROR.cols[c] = {}); for (const [id, doc] of changed[i]){ into[id] = doc; n++; } });
  MIRROR.at = started;
  if (n) await cachePut(MIRROR);
  return MIRROR.cols;
}

// The records the way the app sees them: deleted ones left out, shop settings apart.
export function asState(cols){
  const S = {settings: (cols.config || {}).settings || {}, bot: (cols.config || {}).bot || {}};
  for (const c of COLS){ if (c === 'config') continue; const o = {}; for (const [id, v] of Object.entries(cols[c] || {})) if (v && !v.deleted) o[id] = v; S[c] = o; }
  return S;
}

// Merge fields into one document and stamp updatedAt with the server's time, as the app does, so phones pick the change up.
// `paths` lists the field paths to change (nested keys as arrays, e.g. [['users', '12345']]); by default every top-level field given.
const fieldPath = parts => parts.map(f => /^[A-Za-z_][A-Za-z0-9_]*$/.test(f) ? f : '`' + String(f).replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`').join('.');
const deepMerge = (a, b) => { const o = {...(a || {})}; for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? deepMerge(o[k], v) : v; return o; };
export async function mergeDoc(env, col, id, data, paths){
  const res = await call(env, ':commit', {writes: [{
    update: {name: `projects/${serviceAccount(env).project_id}/databases/(default)/documents/${col}/${id}`, fields: encode(data).mapValue.fields},
    updateMask: {fieldPaths: (paths || Object.keys(data).map(k => [k])).map(fieldPath)},
    updateTransforms: [{fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME'}]
  }]});
  if (MIRROR){ const into = MIRROR.cols[col] || (MIRROR.cols[col] = {}); into[id] = deepMerge(into[id], data); }
  return res;
}
const docName = (env, col, id) => `projects/${serviceAccount(env).project_id}/databases/(default)/documents/${col}/${id}`;

// One document straight from Firestore (not the copy), with its updateTime for a safe follow-up write.
export async function getDoc(env, col, id){
  const res = await fetch(`${base(env)}/${col}/${encodeURIComponent(id)}`, {headers: {authorization: 'Bearer ' + await accessToken(env)}});
  if (res.status === 404) return null;
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Firestore read ${col}/${id} failed (${res.status}): ${j && j.error ? j.error.message : ''}`);
  return {data: decodeFields(j.fields), updateTime: j.updateTime};
}

/* Several writes that all succeed or all fail. Each: {col, id, data, paths?, ifUpdateTime?, mustNotExist?}.
   Without `paths` the document is written whole (a new record); with `paths` only those fields change.
   Every write stamps updatedAt with the server's time, like the app, so phones pick it up. */
export class Conflict extends Error {}
export async function commit(env, writes){
  const body = {writes: writes.map(w => ({
    update: {name: docName(env, w.col, w.id), fields: encode(w.data).mapValue.fields},
    ...(w.paths ? {updateMask: {fieldPaths: w.paths.map(fieldPath)}} : {}),
    updateTransforms: [{fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME'}],
    ...(w.ifUpdateTime ? {currentDocument: {updateTime: w.ifUpdateTime}} : w.mustNotExist ? {currentDocument: {exists: false}} : {})
  }))};
  const res = await fetch(base(env) + ':commit', {method: 'POST', headers: {authorization: 'Bearer ' + await accessToken(env), 'content-type': 'application/json'}, body: JSON.stringify(body)});
  const j = await res.json().catch(() => null);
  if (!res.ok){
    const msg = j && j.error ? j.error.message : '';
    if (res.status === 409 || /FAILED_PRECONDITION|precondition|already exists/i.test(`${j && j.error && j.error.status} ${msg}`)) throw new Conflict(msg || 'conflict');
    throw new Error(`Firestore save failed (${res.status}): ${msg}`);
  }
  if (MIRROR) for (const w of writes){ if (!COLS.includes(w.col)) continue; const into = MIRROR.cols[w.col] || (MIRROR.cols[w.col] = {}); into[w.id] = w.paths ? deepMerge(into[w.id], w.data) : {...w.data}; }
  return j;
}
export const resetMirror = () => { MIRROR = null; TOKEN = null; };
