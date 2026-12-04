// core.js: the shop's calculations, shared by the web app (app.js) and the Telegram bot (bot/worker.js).
// No screens and no database here. makeCore(S) works on the records in S: one object per collection, keyed by id.
'use strict';
export const COLS = ['config','members','products','customers','suppliers','purchases','adjustments','sales','payments','expenses','accounts','transfers','equity','cashcounts','rates','debts','supdebts'];
export const EXP_CATS = ['Rent','Salaries','Transport & fuel','Electricity & generator','Phone & internet','Taxes & fees','Repairs & maintenance','Meals','Other'];
// Older records only say how they were paid; this maps them to the matching account.
export const METHOD_ACC = {'Cash':'cash', 'Orange Money':'orange', 'MTN MoMo':'mtn', 'Bank transfer':'bank', 'Cheque':'bank'};

/* ----- numbers and dates ----- */
export const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
export const r3 = x => Math.round(x * 1000) / 1000;
export function todayStr(){ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
export function parseNum(v){
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().replace(/[\s  ']/g, '').replace(/gnf$/i,'');
  if (!s) return NaN;
  const commas = (s.match(/,/g) || []).length, dots = (s.match(/\./g) || []).length;
  if (commas && dots){
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (commas === 1 && /,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = Number(s);
  return isFinite(n) ? n : NaN;
}
export const num = v => { const n = parseNum(v); return isNaN(n) ? 0 : n; };
export const nf0 = new Intl.NumberFormat('en-US', {maximumFractionDigits:0});
export const nf2 = new Intl.NumberFormat('en-US', {maximumFractionDigits:2});
export const money = n => nf0.format(Math.round(n || 0));
export const qtyFmt = n => nf2.format(r3(n || 0));
export const fmtAcc = (v, cur) => cur === 'USD' ? (v < 0 ? '−$' : '$') + nf2.format(Math.abs(Math.round((v || 0) * 100) / 100)) : money(v) + ' GNF';
export const invNo = (no, series) => `${series || 'A'}-${String(no || 0).padStart(6, '0')}`;
export const invNoS = s => invNo(s.no, s.series);

/* ----- derived data: stock, balances, accounts, profit ----- */
/* ----- invoices in French: shared by the app's printed invoice and the bot's PDF ----- */
// Shop details printed on invoices. Empty settings fall back to the shop's paper invoice book.
export const SHOP_DEFAULTS = {shopName: 'OSSEILY GROUP', tagline: 'Tout pour le bâtiment · Électroménager · Plomberie', address: 'Madina Boussoura, Route du Niger, en face du Centre Alpha Amadou', phone: '(+224) 624 00 27 38 / 628 20 00 00', email: 'osseilyali@gmail.com', city: 'Conakry', footer: 'Les marchandises vendues ne sont ni reprises, ni échangées'};
export function shopInfoOf(settings = {}){ const o = {}; for (const k of Object.keys(SHOP_DEFAULTS)){ const v = settings[k]; o[k] = v != null && String(v).trim() !== '' ? String(v) : SHOP_DEFAULTS[k]; } return o; }
export function enLettres(n){
  n = Math.round(Math.abs(n));
  if (n === 0) return 'zéro';
  const U = ['','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze','treize','quatorze','quinze','seize','dix-sept','dix-huit','dix-neuf'];
  const T = ['','dix','vingt','trente','quarante','cinquante','soixante'];
  const below100 = x => {
    if (x < 20) return U[x];
    if (x < 70){ const t = Math.floor(x / 10), u = x % 10; return T[t] + (u === 1 ? ' et un' : u ? '-' + U[u] : ''); }
    if (x < 80) return 'soixante' + (x === 71 ? ' et onze' : '-' + U[x - 60]);
    if (x === 80) return 'quatre-vingts';
    return 'quatre-vingt-' + U[x - 80];
  };
  const below1000 = (x, last) => {
    const c = Math.floor(x / 100), r = x % 100;
    let s = c === 0 ? '' : c === 1 ? 'cent' : U[c] + ' cent' + (r === 0 && last ? 's' : '');
    if (r) s += (s ? ' ' : '') + (r === 80 && !last ? 'quatre-vingt' : below100(r));
    return s;
  };
  const parts = [];
  const mds = Math.floor(n / 1e9), mns = Math.floor(n / 1e6) % 1000, ms = Math.floor(n / 1000) % 1000, rest = n % 1000;
  if (mds) parts.push((mds === 1 ? 'un' : below1000(mds, true)) + ' milliard' + (mds > 1 ? 's' : ''));
  if (mns) parts.push((mns === 1 ? 'un' : below1000(mns, true)) + ' million' + (mns > 1 ? 's' : ''));
  if (ms) parts.push(ms === 1 ? 'mille' : below1000(ms, false) + ' mille');
  if (rest) parts.push(below1000(rest, true));
  return parts.join(' ');
}
export const frNum = v => new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 0}).format(Math.round(v || 0)).replace(/[  ]/g, ' ');
export const frQty = v => new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 2}).format(r3(v || 0)).replace(/[  ]/g, ' ');
export const frDate = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; };
export const METHOD_FR = {'Cash': 'Espèces', 'Bank transfer': 'Virement bancaire', 'Cheque': 'Chèque', 'Other': 'Autre'};
export function payLabelFrOf(S, r){
  const a = r.accountId && S.accounts[r.accountId];
  if (a) return ['cash', 'safe'].includes(a.type) ? 'Espèces' : a.name;
  return METHOD_FR[r.method] || r.method || 'Espèces';
}
export const montantEnLettres = v => { const w = enLettres(v); return w.charAt(0).toUpperCase() + w.slice(1) + ' francs guinéens'; };

export function makeCore(S){
  const custName = s => s.customerId ? ((S.customers[s.customerId] || {}).name || 'Removed customer') : (s.walkin || 'Walk-in customer');
  function purchaseCalc(p){
    const rate = (p.currency && p.currency !== 'GNF') ? num(p.rate) : 1;
    const lines = (p.lines || []).map(l => { const qty = num(l.qty), price = num(l.price); return {...l, qty, price, goods: qty * price * rate}; });
    const goods = sum(lines, l => l.goods);
    const extras = sum(p.extras || [], x => num(x.amount));
    lines.forEach(l => { l.extra = goods > 0 ? extras * l.goods / goods : (lines.length ? extras / lines.length : 0); l.landed = l.goods + l.extra; l.unit = l.qty > 0 ? l.landed / l.qty : 0; });
    const paid = sum(Object.values(p.payments || {}).filter(x => x && !x.void), x => num(x.amount));
    const unpaidExtras = sum((p.extras || []).filter(x => !x.accountId), x => num(x.amount));
    return {rate, lines, goods, extras, landed: goods + extras, paid, balance: goods - paid, unpaidExtras};
  }
  function derive(){
    const sales = [], expenses = [], payments = [];
    for (const [id, s] of Object.entries(S.sales)){
      if (!s || !Array.isArray(s.items) || !s.date) continue;
      const items = s.items.map(i => ({productId:i.productId, name:i.name, brand:i.brand, sku:i.sku, qty:+i.qty || 0, price:+i.price || 0, cost:+i.cost || 0, special: !!i.special, costAcc: i.costAcc || ''}));
      const subtotal = sum(items, i => i.qty * i.price), discount = +s.discount || 0, total = subtotal - discount;
      const paid = +s.paid || 0;
      // Deliver later: the goods stay in the shop, kept for the customer, until deliveries record them leaving (line index -> quantity).
      const later = !!s.deliverLater;
      const dlv = later ? Object.entries(s.deliveries || {}).filter(([, d]) => d && !d.void && d.items && d.date).map(([did, d]) => ({...d, id: did})).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.at || '').localeCompare(String(b.at || ''))) : [];
      items.forEach((it, k) => { it.delivered = later ? Math.min(it.qty, r3(sum(dlv, d => +d.items[k] || 0))) : it.qty; it.pending = r3(it.qty - it.delivered); });
      const pending = later ? r3(sum(items, i => i.pending)) : 0;
      sales.push({...s, id, series: (s.series || 'A'), items, subtotal, discount, total, cogs: sum(items, i => i.qty * i.cost), paid, balance: total - paid, void: !!s.void, deliverLater: later, dlv, pending});
    }
    for (const [id, e] of Object.entries(S.expenses)) if (e && e.amount != null && e.date) expenses.push({...e, id, amount: +e.amount || 0, void: !!e.void});
    for (const [id, p] of Object.entries(S.payments)) if (p && p.amount != null && p.date) payments.push({...p, id, amount: +p.amount || 0, void: !!p.void});
    const desc = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
    sales.sort((a, b) => desc(a, b) || String(b.at || '').localeCompare(String(a.at || '')) || (b.no || 0) - (a.no || 0));
    expenses.sort((a, b) => desc(a, b) || String(b.at || '').localeCompare(String(a.at || '')));
    payments.sort((a, b) => desc(a, b) || String(b.at || '').localeCompare(String(a.at || '')));

    const prod = {};
    const P = id => prod[id] || (prod[id] = {stock:0, costQty:0, costSum:0, transit:0, moves:0, sold:0, reserved:0});
    Object.keys(S.products).forEach(P);
    const pc = {};
    for (const [id, p] of Object.entries(S.purchases)){
      const c = purchaseCalc(p); pc[id] = c;
      for (const l of c.lines){
        if (!l.productId) continue;
        const x = P(l.productId); x.moves++;
        if (p.status === 'received'){ x.stock += l.qty; x.costQty += l.qty; x.costSum += l.landed; } else x.transit += l.qty;
      }
    }
    for (const a of Object.values(S.adjustments)){
      if (!a.productId) continue;
      const x = P(a.productId), q = +a.qty || 0;
      x.stock += q; x.moves++;
      if (q > 0 && +a.unitCost > 0){ x.costQty += q; x.costSum += q * (+a.unitCost); }
    }
    const maxNoBy = {};
    for (const s of sales){
      maxNoBy[s.series] = Math.max(maxNoBy[s.series] || 0, +s.no || 0);
      if (s.void) continue;
      for (const i of s.items){ if (!i.productId) continue; const x = P(i.productId); if (!i.special){ x.stock -= i.delivered; x.reserved += i.pending; } x.sold += i.qty; x.moves++; }
    }
    let stockValue = 0;
    for (const [id, x] of Object.entries(prod)){
      // stock = what is physically in the shop; reserved = sold but not yet delivered; avail = what can still be sold.
      x.stock = r3(x.stock); x.reserved = r3(x.reserved); x.avail = r3(x.stock - x.reserved);
      x.avg = x.costQty > 0 ? x.costSum / x.costQty : (+(S.products[id] && S.products[id].cost) || 0);
      if (x.avail > 0 && S.products[id] && !S.products[id].special) stockValue += x.avail * x.avg;
    }
    let transitValue = 0, transitCount = 0;
    for (const [id, p] of Object.entries(S.purchases)) if (p.status !== 'received'){ transitValue += pc[id].landed; transitCount++; }
    const custBal = {};
    const debts = Object.entries(S.debts).filter(([, d]) => d && !d.void && d.customerId && +d.amount > 0).map(([id, d]) => ({...d, id, amount: +d.amount, balance: +d.amount, date: d.date || '', isDebt: true}));
    for (const d of debts) custBal[d.customerId] = (custBal[d.customerId] || 0) + d.amount;
    for (const s of sales){ if (s.void || !s.customerId) continue; custBal[s.customerId] = (custBal[s.customerId] || 0) + s.balance; }
    for (const p of payments){ if (p.void || !p.customerId) continue; custBal[p.customerId] = (custBal[p.customerId] || 0) - p.amount; }
    // later payments settle the oldest unpaid invoices first
    const invRemain = {}, pools = {};
    for (const p of payments) if (!p.void && p.customerId) pools[p.customerId] = (pools[p.customerId] || 0) + p.amount;
    const asc = [...debts, ...sales.filter(s => !s.void && s.balance > 0.5)].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.at || '').localeCompare(String(b.at || '')));
    for (const s of asc){
      if (!s.customerId){ invRemain[s.id] = s.balance; continue; }
      const pool = pools[s.customerId] || 0, take = Math.min(pool, s.balance);
      pools[s.customerId] = pool - take; invRemain[s.id] = s.balance - take;
    }
    const supBal = {};
    for (const [id, p] of Object.entries(S.purchases)){ if (!p.supplierId) continue; supBal[p.supplierId] = (supBal[p.supplierId] || 0) + pc[id].balance; }
    // old supplier debts from before the app; paid like purchases
    const supDebts = Object.entries(S.supdebts).filter(([, d]) => d && !d.void && d.supplierId && +d.amount > 0).map(([id, d]) => { const paid = sum(Object.values(d.payments || {}).filter(x => x && !x.void), x => num(x.amount)); return {...d, id, amount: +d.amount, paid, balance: +d.amount - paid, date: d.date || ''}; });
    for (const d of supDebts) supBal[d.supplierId] = (supBal[d.supplierId] || 0) + d.balance;
    // money accounts: opening balance + every movement dated on or after the account's start date
    const acc = {}, extraCosts = [];
    for (const [id, a] of Object.entries(S.accounts)) acc[id] = {bal: +a.opening || 0, from: a.openingDate || '', cur: a.currency || 'GNF', rows: [], lastCount: null};
    const accOf = r => { if (r.accountId && acc[r.accountId]) return r.accountId; const m = METHOD_ACC[r.method]; return m && acc[m] ? m : ''; };
    const mv = (id, date, amt, kind, what, sub, act, at) => { const x = acc[id]; if (!x || !amt || !date || (x.from && date < x.from)) return; x.bal += amt; x.rows.push({date, amt, kind, what, sub, act, at: at || ''}); };
    const nm = id => (S.accounts[id] || {}).name || '?';
    for (const s of sales) if (!s.void && s.paid) mv(accOf(s), s.date, s.paid, 'sale', `Sale ${invNoS(s)}`, custName(s), `data-act="openSale" data-id="${s.id}"`, s.at);
    for (const s of sales) if (!s.void) for (const i of s.items) if (i.special && i.costAcc && acc[i.costAcc] && acc[i.costAcc].cur !== 'USD' && i.qty * i.cost > 0)
      mv(i.costAcc, s.date, -(i.qty * i.cost), 'sup', 'Special order bought', `${i.name} · ${invNoS(s)}`, `data-act="openSale" data-id="${s.id}"`, s.at);
    for (const p of payments) if (!p.void) mv(accOf(p), p.date, p.amount, 'sale', 'Customer payment', (S.customers[p.customerId] || {}).name || '', p.customerId ? `data-act="openCustomer" data-id="${p.customerId}"` : '', p.at);
    for (const e of expenses) if (!e.void) mv(accOf(e), e.date, -e.amount, 'exp', e.category, e.note || '', '', e.at);
    for (const [id, p] of Object.entries(S.purchases)) for (const pay of Object.values(p.payments || {})){
      if (!pay || pay.void) continue; const a = accOf(pay);
      mv(a, pay.date || p.date, -((acc[a] && acc[a].cur === 'USD') ? (+pay.fxAmount || 0) : (+pay.amount || 0)), 'sup', 'Supplier payment', (S.suppliers[p.supplierId] || {}).name || p.ref || '', `data-act="openPurchase" data-id="${id}"`, pay.at);
    }
    for (const d of supDebts) for (const pay of Object.values(d.payments || {})){
      if (!pay || pay.void) continue; const a = accOf(pay);
      mv(a, pay.date || d.date, -((acc[a] && acc[a].cur === 'USD') ? (+pay.fxAmount || 0) : (+pay.amount || 0)), 'sup', 'Old debt payment', (S.suppliers[d.supplierId] || {}).name || '', `data-act="openSupplier" data-id="${d.supplierId}"`, pay.at);
    }
    for (const [id, p] of Object.entries(S.purchases)) (p.extras || []).forEach((x, i) => {
      if (!x || !x.accountId || !acc[x.accountId] || acc[x.accountId].cur === 'USD' || !(+x.amount > 0)) return;
      mv(x.accountId, x.paidDate || p.date, -(+x.amount), 'sup', x.label || 'Purchase cost', p.ref || (S.suppliers[p.supplierId] || {}).name || (p.kind === 'import' ? 'Import' : 'Purchase'), `data-act="openPurchase" data-id="${id}"`, (p.createdAt || '') + i);
    });
    for (const [id, t] of Object.entries(S.transfers)){
      if (t.void) continue; const fee = +t.fee || 0, fcur = (acc[t.from] || {}).cur;
      mv(t.from, t.date, -((+t.amount || 0) + fee), 'tr', `Transfer to ${nm(t.to)}`, fee ? `includes ${fmtAcc(fee, fcur)} fee` : (t.note || ''), `data-act="openTransfer" data-id="${id}"`, t.at);
      mv(t.to, t.date, +t.toAmount || 0, 'tr', `Transfer from ${nm(t.from)}`, t.note || '', `data-act="openTransfer" data-id="${id}"`, t.at);
      if (fee && acc[t.from] && !(acc[t.from].from && t.date < acc[t.from].from)) extraCosts.push({id: 'fee-' + id, date: t.date, category: 'Bank & mobile money fees', amount: fcur === 'USD' ? fee * (+t.rate || 0) : fee, method: nm(t.from), note: 'Transfer fee', auto: true});
    }
    for (const [id, q] of Object.entries(S.equity)){
      if (q.void) continue;
      mv(q.accountId, q.date, q.kind === 'out' ? -(+q.amount || 0) : (+q.amount || 0), 'own', q.kind === 'out' ? 'Owner took money out' : 'Owner put money in', q.note || '', `data-act="openEquity" data-id="${id}"`, q.at);
    }
    for (const [id, k] of Object.entries(S.cashcounts)){
      const x = acc[k.accountId]; if (!x) continue;
      if (!x.lastCount || String(k.at || k.date) > String(x.lastCount.at || x.lastCount.date)) x.lastCount = k;
      const diff = +k.diff || 0;
      mv(k.accountId, k.date, diff, 'count', 'Cash count difference', `counted ${fmtAcc(+k.counted || 0, x.cur)}`, '', k.at);
      if (diff && x.cur !== 'USD' && !(x.from && k.date < x.from)) extraCosts.push({id: 'cc-' + id, date: k.date, category: 'Cash count difference', amount: -diff, method: nm(k.accountId), note: diff < 0 ? 'Cash short at the count' : 'Cash over at the count', auto: true});
    }
    // dollar rate: set by hand, one entry per day; the newest day wins
    const rateHist = Object.entries(S.rates).map(([id, r]) => ({id, date: r.date || id, rate: +r.rate || 0, by: r.by, at: r.at})).filter(r => r.rate > 0).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : String(b.at || '').localeCompare(String(a.at || '')));
    return {debts, supDebts, sales, expenses, payments, prod, pc, maxNoBy, stockValue, transitValue, transitCount, custBal, supBal, invRemain, acc, extraCosts, rateHist, rate: rateHist[0] || null};
  }
  function periodStats(D, pred){
    const ss = D.sales.filter(s => !s.void && pred(s.date));
    const revenue = sum(ss, s => s.total), cogs = sum(ss, s => s.cogs), gross = revenue - cogs;
    const ex = [...D.expenses, ...D.extraCosts].filter(e => !e.void && pred(e.date)), expenses = sum(ex, e => e.amount);
    const pays = D.payments.filter(p => !p.void && pred(p.date));
    return {ss, ex, pays, count: ss.length, revenue, cogs, gross, expenses, net: gross - expenses, margin: revenue > 0 ? gross / revenue : 0, cashIn: sum(ss, s => s.paid) + sum(pays, p => p.amount)};
  }
  /* ----- correcting a cost that was typed wrong -----
     The cost of stock is the weighted average of what came in (purchases received, opening stock and other
     increases with a cost). A wrong number is fixed where it was typed: an opening-stock or increase entry
     gets its unit cost replaced (a purchase is corrected in the purchase). Genuine different prices still average. */
  // where a product's cost comes from: entries that added stock, newest first
  function costSources(D, pid){
    const out = [];
    for (const [id, p] of Object.entries(S.purchases)) if (p.status === 'received' && D.pc[id]) D.pc[id].lines.forEach(l => { if (l.productId === pid && l.qty > 0) out.push({kind: 'purchase', id, date: p.receivedDate || p.date, qty: l.qty, unit: l.unit, ref: p.ref || '', supplierId: p.supplierId || ''}); });
    for (const [id, a] of Object.entries(S.adjustments)) if (a.productId === pid && +a.qty > 0) out.push({kind: 'adj', id, date: a.date, qty: +a.qty, unit: +a.unitCost || 0, reason: a.reason || 'Adjustment'});
    return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  // what replacing an entry's unit cost changes: the new average, and the sales made since that entry with their old cost
  function costFixPlan(D, pid, adjId, newCost){
    const a = S.adjustments[adjId], x = D.prod[pid] || {costQty: 0, costSum: 0, avg: 0};
    if (!a || a.productId !== pid || !(+a.qty > 0)) return null;
    const q = +a.qty, old = +a.unitCost || 0, nc = Math.max(0, +newCost || 0);
    const qty = x.costQty - (old > 0 ? q : 0) + (nc > 0 ? q : 0), total = x.costSum - (old > 0 ? q * old : 0) + (nc > 0 ? q * nc : 0);
    const avg = qty > 0 ? total / qty : (+(S.products[pid] || {}).cost || 0), newAvg = Math.round(avg * 100) / 100;
    const sales = [];
    for (const s of D.sales) if (!s.void && String(s.date) >= String(a.date || '')) s.items.forEach((i, idx) => {
      if (i.productId !== pid || i.special || Math.abs((+i.cost || 0) - newAvg) < 0.5) return;
      sales.push({id: s.id, idx, date: s.date, no: s.no, series: s.series, qty: +i.qty || 0, oldCost: +i.cost || 0, newCost: newAvg, customer: custName(s)});
    });
    return {adjId, date: a.date, qty: q, reason: a.reason || '', oldCost: old, newCost: nc, oldAvg: x.avg || 0, newAvg, sales};
  }
  return {custName, purchaseCalc, derive, periodStats, costSources, costFixPlan};
}
