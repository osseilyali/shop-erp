// Documents in the chat: photos and PDFs he sends are attached to a sale or a purchase exactly as the app attaches
// them, and he can ask for an invoice or a delivery note as a PDF, or for the documents kept with a record.
import { invNoS } from '../core.js';
import { findCustomer, findSupplier } from './match.js';
import { esc, dayLabel, words } from './answers.js';

export const FILE_PART = 700000;              // base64 characters per Firestore document (as the app)
export const FILE_MAX_PDF = 4 * 1024 * 1024;  // as the app
const FILE_MAX_IMAGE = 4 * 1024 * 1024;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
const money = n => Math.round(n || 0).toLocaleString('en-US').replace(/,/g, ' ');

const T = {
  ar: {
    attachTo: '📎 على أيّا facture أو شراء بحطّ هالمستند؟', nothingToAttach: 'ما في facture أو شراء لحطّ المستند عليه.',
    attached: (what, n) => `📎 انحفظ مع ${what}${n > 1 ? ` (${n} مستندات)` : ''}.`, removed: '↩️ انشال المستند.',
    onCard: n => `📎 بينحفظ مع البطاقة لما تكبس ✅ (${n}).`, cardLine: n => `📎 ${n} مستند`, saveFailed: '⚠️ ما قدرت إحفظ المستند، جرّب ابعتو من جديد.',
    tooBig: '⚠️ الـ PDF أكبر من 4 MB. صوّر الصفحات وابعتهن صور.', notDoc: 'بقبل بس صور أو PDF.', bigImage: '⚠️ الصورة كبيرة كتير كملف. ابعتها كصورة عادية.',
    whichInvoice: 'أيّا facture؟', noInvoice: q => `ما لقيت facture${q ? ` لـ «${esc(q)}»` : ''}.`, noDelivery: no => `ما في تسليم مسجّل على ${no}.`,
    noFiles: what => `ما في مستندات محفوظة مع ${what}.`, whichRecord: 'أيّا facture أو شراء؟', sentInvoice: no => `📄 Facture ${no}`, sentDelivery: no => `📄 Bon de livraison ${no}`,
    invoiceOf: (no, who) => `facture ${no}${who ? ` (${who})` : ''}`, purchaseOf: what => `الشراء ${what}`, sending: '📄 عم حضّر الملف…'
  },
  fr: {
    attachTo: '📎 Sur quelle facture ou quel achat ranger ce document ?', nothingToAttach: 'Aucune facture ni aucun achat où ranger ce document.',
    attached: (what, n) => `📎 Enregistré avec ${what}${n > 1 ? ` (${n} documents)` : ''}.`, removed: '↩️ Document retiré.',
    onCard: n => `📎 Sera enregistré avec la carte quand vous appuierez sur ✅ (${n}).`, cardLine: n => `📎 ${n} document${n > 1 ? 's' : ''}`, saveFailed: '⚠️ Le document n’a pas pu être enregistré, renvoyez-le.',
    tooBig: '⚠️ Le PDF dépasse 4 Mo. Photographiez les pages et envoyez les photos.', notDoc: 'Seulement des photos ou des PDF.', bigImage: '⚠️ Image trop lourde en fichier : envoyez-la comme photo.',
    whichInvoice: 'Quelle facture ?', noInvoice: q => `Aucune facture${q ? ` pour « ${esc(q)} »` : ''}.`, noDelivery: no => `Aucune livraison enregistrée sur ${no}.`,
    noFiles: what => `Aucun document enregistré avec ${what}.`, whichRecord: 'Quelle facture ou quel achat ?', sentInvoice: no => `📄 Facture ${no}`, sentDelivery: no => `📄 Bon de livraison ${no}`,
    invoiceOf: (no, who) => `la facture ${no}${who ? ` (${who})` : ''}`, purchaseOf: what => `l’achat ${what}`, sending: '📄 Je prépare le fichier…'
  }
};
T.en = {...T.fr, attachTo: '📎 Which invoice or purchase should this document go with?', attached: (what, n) => `📎 Saved with ${what}${n > 1 ? ` (${n} documents)` : ''}.`, removed: '↩️ Document removed.',
  onCard: n => `📎 Will be saved with the card when you tap ✅ (${n}).`, cardLine: n => `📎 ${n} document${n > 1 ? 's' : ''}`, whichInvoice: 'Which invoice?', noInvoice: q => `No invoice${q ? ` for “${esc(q)}”` : ''}.`,
  noDelivery: no => `No delivery recorded on ${no}.`, noFiles: what => `No documents saved with ${what}.`, whichRecord: 'Which invoice or purchase?', invoiceOf: (no, who) => `invoice ${no}${who ? ` (${who})` : ''}`, purchaseOf: what => `the purchase ${what}`};
export const dwords = lang => T[lang] || T.ar;

// The photo or file in a message: Telegram keeps several sizes of a photo; the app keeps photos at 1600 px at most.
export function incomingDoc(msg){
  if (Array.isArray(msg.photo) && msg.photo.length){
    const sizes = msg.photo.slice().sort((a, b) => (a.width * a.height) - (b.width * b.height));
    const pick = sizes.filter(p => Math.max(p.width || 0, p.height || 0) <= 1600).pop() || sizes[0];
    return {file_id: pick.file_id, name: `photo-${new Date().toISOString().slice(0, 10)}.jpg`, type: 'image/jpeg', size: pick.file_size || 0};
  }
  const d = msg.document;
  if (!d) return null;
  const type = d.mime_type || (/\.pdf$/i.test(d.file_name || '') ? 'application/pdf' : '');
  if (/^audio\//.test(type)) return null;
  if (type === 'application/pdf') return (d.file_size || 0) > FILE_MAX_PDF ? {error: 'tooBig'} : {file_id: d.file_id, name: d.file_name || 'document.pdf', type, size: d.file_size || 0};
  if (/^image\/(jpeg|png|webp)$/.test(type)) return (d.file_size || 0) > FILE_MAX_IMAGE ? {error: 'bigImage'} : {file_id: d.file_id, name: d.file_name || 'photo.jpg', type, size: d.file_size || 0};
  return {error: 'notDoc'};
}

const saleLabel = (S, core, s, wd) => `${invNoS(s)} · ${core.custName(s)} · ${money(s.total)} · ${dayLabel(s.date, wd)}`;
const purchaseLabel = (S, p, wd) => `🚚 ${p.ref || (p.kind === 'import' ? 'Import' : 'Achat')} · ${(S.suppliers[p.supplierId] || {}).name || '—'} · ${dayLabel(p.date, wd)}`;
export function recordName(S, D, core, col, id, lang){
  const t = dwords(lang);
  if (col === 'sales'){ const s = D.sales.find(x => x.id === id); return s ? t.invoiceOf(invNoS(s), core.custName(s)) : id; }
  const p = S.purchases[id]; return p ? t.purchaseOf([p.ref, (S.suppliers[p.supplierId] || {}).name].filter(Boolean).join(' · ') || dayLabel(p.date, words(lang))) : id;
}

// Which records a document could go with, from the words he wrote with it (invoice number, customer, supplier).
export function attachTargets(S, D, core, caption, aliases = {}, lang = 'ar'){
  const wd = words(lang), q = String(caption || '').trim();
  let sales = D.sales.filter(s => !s.void), buys = Object.entries(S.purchases).sort((a, b) => String(b[1].date).localeCompare(String(a[1].date)) || String(b[1].createdAt || '').localeCompare(String(a[1].createdAt || '')));
  let picked = null;
  const inv = q.match(/\b([a-z])\s*-?\s*0*(\d{1,6})\b/i) || q.match(/\b0*(\d{1,6})\b/);
  if (inv){
    const series = inv[2] ? inv[1].toUpperCase() : '', no = +(inv[2] || inv[1]);
    const hit = sales.filter(s => +s.no === no && (!series || s.series === series));
    if (hit.length) picked = {sales: hit, buys: []};
  }
  if (!picked && q){
    const fc = findCustomer(S, {name: q}, aliases.customers), fs = findSupplier(S, {name: q}, aliases.suppliers);
    const cids = fc.id ? [fc.id] : fc.options || [], sids = fs.id ? [fs.id] : fs.options || [];
    const refs = buys.filter(([, p]) => p.ref && norm(q).includes(norm(p.ref)));
    if (cids.length || sids.length || refs.length) picked = {sales: sales.filter(s => cids.includes(s.customerId)), buys: [...refs, ...buys.filter(([id, p]) => sids.includes(p.supplierId) && !refs.some(([k]) => k === id))]};
  }
  if (!picked) picked = {sales: sales.slice(0, 4), buys: buys.slice(0, 2)};
  const opts = [...picked.sales.slice(0, 6).map(s => ({label: saleLabel(S, core, s, wd), set: {target: 'sales:' + s.id}})), ...picked.buys.slice(0, 3).map(([k, p]) => ({label: purchaseLabel(S, p, wd), set: {target: 'purchases:' + k}}))];
  return opts.slice(0, 7);
}

export function b64Of(bytes){
  if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
// The same documents the app writes: parts in `files`, and the list on the record (col is "sales" or "purchases").
export function attachWrites(col, recId, files, by){
  const writes = [], undo = [], add = {}, at = new Date().toISOString();
  for (const f of files){
    const fid = uid(), b64 = b64Of(f.bytes), n = Math.max(1, Math.ceil(b64.length / FILE_PART));
    for (let i = 0; i < n; i++) writes.push({col: 'files', id: `${fid}-${i}`, data: {[col === 'purchases' ? 'purchaseId' : 'saleId']: recId, i, n, data: b64.slice(i * FILE_PART, (i + 1) * FILE_PART), by, at, via: 'telegram'}});
    add[fid] = {name: f.name, type: f.type, size: f.bytes.length, parts: n, at, by};
    undo.push({col, id: recId, file: fid, parts: n});
  }
  writes.push({col, id: recId, data: {files: add}, paths: Object.keys(add).map(fid => ['files', fid])});
  return {writes, undo};
}
// Removing, as the app removes: the parts are emptied, the record keeps a "removed" mark.
export function removeFileWrites(u, by){
  const at = new Date().toISOString(), w = [];
  for (let i = 0; i < (u.parts || 1); i++) w.push({col: 'files', id: `${u.file}-${i}`, data: {data: '', removed: true}, paths: [['data'], ['removed']]});
  w.push({col: u.col, id: u.id, data: {files: {[u.file]: {removed: true, removedAt: at, removedBy: by}}}, paths: [['files', u.file, 'removed'], ['files', u.file, 'removedAt'], ['files', u.file, 'removedBy']]});
  return w;
}

/* ----- asking for documents: an invoice PDF, a delivery note PDF, or the files kept with a record ----- */
export const DOC_TOOLS = ['send_invoice', 'send_delivery_note', 'get_documents'];
// {send: {type, col, id, did?}} | {ask: {kind, query, title, options}} | {text}
export function docRequest(fn, args, ctx){
  const {S, D, core} = ctx, lang = ['ar', 'fr', 'en'].includes(args.lang) ? args.lang : 'ar', t = dwords(lang), wd = words(lang), aliases = ctx.aliases || {};
  const ask = (title, options) => ({lang, ask: {kind: 'doc', query: '', title, options}});
  if (args.target){ const [col, id] = String(args.target).split(':'); return {lang, send: {type: fn === 'get_documents' ? 'files' : fn === 'send_delivery_note' ? 'delivery' : 'invoice', col, id}}; }
  let sales = D.sales.filter(s => fn !== 'send_delivery_note' || (s.deliverLater && s.dlv.length));
  const invQ = String(args.invoice_no || '').trim();
  if (invQ){ const m = invQ.match(/^([a-z])?\s*-?\s*0*(\d+)$/i); if (m) sales = sales.filter(s => +s.no === +m[2] && (!m[1] || s.series === m[1].toUpperCase())); else sales = sales.filter(s => invNoS(s) === invQ.toUpperCase()); }
  const name = String(args.customer_name || '').trim();
  if (args.customer_id || name){ const fc = findCustomer(S, {id: args.customer_id, name}, aliases.customers), ids = fc.id ? [fc.id] : fc.options || []; sales = ids.length ? sales.filter(s => ids.includes(s.customerId)) : sales.filter(s => name && norm(s.walkin).includes(norm(name))); }
  let buys = [];
  if (fn === 'get_documents' && (args.supplier_id || args.supplier_name || args.ref)){
    const fs = findSupplier(S, {id: args.supplier_id, name: args.supplier_name}, aliases.suppliers), sids = fs.id ? [fs.id] : fs.options || [];
    buys = Object.entries(S.purchases).filter(([, p]) => (sids.includes(p.supplierId) || (args.ref && p.ref && norm(p.ref).includes(norm(args.ref))))).sort((a, b) => String(b[1].date).localeCompare(String(a[1].date)));
    if (!invQ && !name && !args.customer_id) sales = [];
  }
  if (fn === 'get_documents'){ sales = sales.filter(s => Object.values(s.files || {}).some(f => f && !f.removed)); buys = buys.filter(([, p]) => Object.values(p.files || {}).some(f => f && !f.removed)); if (!invQ && !name && !args.customer_id && !buys.length && !args.supplier_id && !args.supplier_name) buys = Object.entries(S.purchases).filter(([, p]) => Object.values(p.files || {}).some(f => f && !f.removed)).sort((a, b) => String(b[1].date).localeCompare(String(a[1].date))); }
  const type = fn === 'get_documents' ? 'files' : fn === 'send_delivery_note' ? 'delivery' : 'invoice';
  const filtered = invQ || name || args.customer_id || args.supplier_id || args.supplier_name || args.ref;
  if (!sales.length && !buys.length) return {lang, text: fn === 'get_documents' ? t.noFiles(name || invQ || args.supplier_name || '…') : fn === 'send_delivery_note' && invQ ? t.noDelivery(invQ) : t.noInvoice(name || invQ)};
  // one clear record: send it; "the invoice of Karim" is his latest one
  if (sales.length + buys.length === 1 || (filtered && sales.length && !buys.length && (invQ || fn !== 'get_documents'))) return sales.length ? {lang, send: {type, col: 'sales', id: sales[0].id}} : {lang, send: {type, col: 'purchases', id: buys[0][0]}};
  return ask(fn === 'get_documents' ? t.whichRecord : t.whichInvoice, [...sales.slice(0, 6).map(s => ({label: saleLabel(S, core, s, wd), set: {target: 'sales:' + s.id}})), ...buys.slice(0, 3).map(([k, p]) => ({label: purchaseLabel(S, p, wd), set: {target: 'purchases:' + k}}))].slice(0, 7));
}
