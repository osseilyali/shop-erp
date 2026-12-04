// The daily brief at closing time (17:30 in Conakry): the numbers of the day, the week and the month, what
// needs attention, and a few actions — written by the AI acting as the shop's business developer, from facts
// computed here (it adds no number of its own). Without the AI, the same facts go out with simple suggestions.
import { sum, invNoS } from '../core.js';
import { esc, words } from './answers.js';
import { claudeModels, FREE_CHOICE } from './claude.js';

const DAY = 86400000;
const iso = t => new Date(t).toISOString().slice(0, 10);
const shift = (d, n) => iso(Date.parse(d + 'T12:00:00Z') + n * DAY);
const g = n => Math.round(n || 0).toLocaleString('en-US').replace(/,/g, ' ');
const pc = (a, b) => b ? Math.round((a - b) / Math.abs(b) * 100) : null;
const prodName = p => [p.name, p.brand, p.sku].filter(Boolean).join(' '); // spaces, not ·: one product reads as one name

// everything the brief talks about, as numbers and short lists
export function briefFacts(S, D, core, today){
  const st = pred => core.periodStats(D, pred);
  const dow = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;           // Monday = 0
  const weekStart = shift(today, -dow), lastWeekStart = shift(weekStart, -7), lastWeekSame = shift(today, -7);
  const month = today.slice(0, 7), dom = +today.slice(8);
  const lm = iso(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 2, 15)).slice(0, 7);
  const lmSame = `${lm}-${String(Math.min(dom, new Date(Date.UTC(+lm.slice(0, 4), +lm.slice(5, 7), 0)).getUTCDate())).padStart(2, '0')}`;
  const daysInMonth = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  const pack = s => ({sales: Math.round(s.revenue), gross: Math.round(s.gross), net: Math.round(s.net), expenses: Math.round(s.expenses), invoices: s.count, margin: s.revenue > 0 ? Math.round(s.gross / s.revenue * 1000) / 10 : 0, cashIn: Math.round(s.cashIn)});
  const day = st(d => d === today), yday = st(d => d === shift(today, -1)), sameDayLastWeek = st(d => d === lastWeekSame);
  const week = st(d => d >= weekStart && d <= today), lastWeek = st(d => d >= lastWeekStart && d <= lastWeekSame);
  const mtd = st(d => d.startsWith(month) && d <= today), lastMtd = st(d => d.startsWith(lm) && d <= lmSame), lastMonth = st(d => d.startsWith(lm));
  // products: best of the month, sold out while selling, sleeping stock, low margins
  const sold30 = {}, soldMonth = {};
  for (const s of D.sales) if (!s.void) for (const i of s.items){
    if (!i.productId) continue;
    const sh = s.subtotal > 0 ? s.total / s.subtotal : 1;
    if (s.date >= shift(today, -30)){ const a = sold30[i.productId] || (sold30[i.productId] = {qty: 0, last: ''}); a.qty += i.qty; if (s.date > a.last) a.last = s.date; }
    if (s.date.startsWith(month)){ const a = soldMonth[i.productId] || (soldMonth[i.productId] = {qty: 0, rev: 0, profit: 0}); a.qty += i.qty; a.rev += i.qty * i.price * sh; a.profit += i.qty * (i.price * sh - (+i.cost || 0)); }
  }
  const P = id => S.products[id] || {};
  const best = Object.entries(soldMonth).sort((a, b) => b[1].profit - a[1].profit).slice(0, 5).map(([id, a]) => ({name: prodName(P(id)), qty: a.qty, sales: Math.round(a.rev), profit: Math.round(a.profit), margin: a.rev > 0 ? Math.round(a.profit / a.rev * 100) : 0}));
  const soldOut = Object.entries(sold30).filter(([id]) => S.products[id] && !P(id).special && (D.prod[id] || {}).avail <= 0).sort((a, b) => b[1].qty - a[1].qty).slice(0, 6).map(([id, a]) => ({name: prodName(P(id)), sold30: a.qty, transit: (D.prod[id] || {}).transit || 0}));
  const lastSale = {}; for (const s of D.sales) if (!s.void) for (const i of s.items) if (i.productId && (!lastSale[i.productId] || s.date > lastSale[i.productId])) lastSale[i.productId] = s.date;
  const sleeping = Object.entries(D.prod).filter(([id, x]) => S.products[id] && !P(id).special && P(id).active !== false && x.avail > 0 && x.avg > 0 && (!lastSale[id] || lastSale[id] < shift(today, -45)))
    .map(([id, x]) => ({name: prodName(P(id)), qty: x.avail, value: Math.round(x.avail * x.avg), lastSold: lastSale[id] || ''})).sort((a, b) => b.value - a.value).slice(0, 5);
  const lowMargin = Object.entries(soldMonth).filter(([, a]) => a.rev > 0 && a.profit / a.rev < 0.08).map(([id, a]) => ({name: prodName(P(id)), margin: Math.round(a.profit / a.rev * 100), sales: Math.round(a.rev)})).slice(0, 5);
  const low = Object.entries(D.prod).filter(([id, x]) => S.products[id] && !P(id).special && P(id).active !== false && +P(id).min > 0 && x.avail <= +P(id).min).length;
  // customers: who owes, since when (oldest unpaid invoice)
  const oldest = {};
  for (const s of D.sales) if (!s.void && s.customerId && (D.invRemain[s.id] || 0) > 0.5 && (!oldest[s.customerId] || s.date < oldest[s.customerId])) oldest[s.customerId] = s.date;
  const debtors = Object.entries(D.custBal).filter(([, v]) => v > 0.5).map(([id, v]) => ({name: (S.customers[id] || {}).name || '?', owes: Math.round(v), days: oldest[id] ? Math.round((Date.parse(today) - Date.parse(oldest[id])) / DAY) : null, phone: (S.customers[id] || {}).phone || ''})).sort((a, b) => b.owes - a.owes);
  const custTotal = sum(debtors, d => d.owes), overdue = debtors.filter(d => d.days != null && d.days > 30);
  // today's lines to check, money, deliveries, suppliers
  const flags = [];
  for (const s of D.sales) if (!s.void && s.date === today){ const sh = s.subtotal > 0 ? s.total / s.subtotal : 1; for (const i of s.items){ const rev = i.qty * i.price * sh, cost = i.qty * (+i.cost || 0); if (!(+i.cost > 0) && rev > 0) flags.push(`${i.name} (${invNoS(s)}): no cost recorded`); else if (rev - cost < -0.5) flags.push(`${i.name} (${invNoS(s)}): sold at a loss`); } }
  const voided = D.sales.filter(s => s.void && s.date === today).length;
  const accounts = Object.entries(D.acc).filter(([id]) => (S.accounts[id] || {}).active !== false).map(([id, x]) => ({name: (S.accounts[id] || {}).name || '?', cur: x.cur, balance: Math.round(x.bal * (x.cur === 'USD' ? 100 : 1)) / (x.cur === 'USD' ? 100 : 1)})).filter(a => a.balance);
  const waiting = D.sales.filter(s => !s.void && s.pending > 0).map(s => ({invoice: invNoS(s), customer: core.custName(s), since: s.date}));
  const supOwed = Math.round(sum(Object.values(D.supBal || {}).filter(v => v > 0), v => v));
  return {
    date: today, weekday: dow, dayOfMonth: dom, daysInMonth,
    today: pack(day), yesterday: pack(yday), sameDayLastWeek: pack(sameDayLastWeek),
    week: pack(week), lastWeekSameDays: pack(lastWeek),
    monthToDate: pack(mtd), lastMonthSameDays: pack(lastMtd), lastMonthFull: pack(lastMonth),
    monthProjection: dom ? Math.round(mtd.revenue / dom * daysInMonth) : 0,
    best, soldOut, sleeping, lowMargin, lowStockCount: low,
    customersOwe: Math.round(custTotal), topDebtors: debtors.slice(0, 5), overdueOver30: overdue.slice(0, 5), overdueCount: overdue.length,
    suppliersOwed: supOwed, accounts, waitingDeliveries: waiting.slice(0, 5), waitingCount: waiting.length,
    todayChecks: flags.slice(0, 6), voidedToday: voided, stockValue: Math.round(D.stockValue || 0),
    dollarRateToday: !!(D.rate && D.rate.date === today)
  };
}

// Short amounts (9.05M, 434M, 850K): easy to read in a brief, and never mistaken for a phone number by Telegram.
const trim = x => x.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
export function short(n){
  const a = Math.abs(n || 0), sg = n < 0 ? '−' : '';
  if (a >= 1e9) return sg + trim((a / 1e9).toFixed(2)) + 'B';
  if (a >= 1e6) return sg + trim((a / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2)) + 'M';
  if (a >= 1e3) return sg + trim((a / 1e3).toFixed(0)) + 'K';
  return sg + String(Math.round(a));
}
const arrow = v => v == null ? '' : ` ${v >= 0 ? '↑' : '↓'}${Math.abs(v)}%`;

const T = {
  ar: {title: 'ملخّص اليوم', today: 'اليوم', week: 'الأسبوع', month: 'الشهر', sales: 'مبيعات', profit: 'ربح', net: 'صافي', margin: 'الهامش',
    vsY: 'المقارنة مع مبارح', vsW: 'المقارنة مع الأسبوع الماضي', vsM: 'المقارنة مع نفس الأيام بالشهر الماضي', proj: 'إذا كمّلنا هيك، الشهر بيسكّر على', noSale: 'ما في مبيعات اليوم',
    attention: '⚠️ انتبه', actions: '🎯 اقتراحات لبكرا', fallback: 'الاقتراحات أوتوماتيكية اليوم، بلا ذكاء اصطناعي',
    collect: 'اتصل فيهن ليدفعوا، صرلهن أكتر من شهر', reorder: 'اطلب من جديد، خلصوا وعم يتباعوا', sleep: 'واقف بالمخزن، اعمل عرض أو حطّو قدّام', margin_: 'راجع السعر، الربح قليل كتير', check: 'صحّح البنود اللي بلا كلفة أو بخسارة، من صفحة التقارير'},
  fr: {title: 'Le point du jour', today: 'Aujourd’hui', week: 'Semaine', month: 'Mois', sales: 'Ventes', profit: 'Bénéfice', net: 'Net', margin: 'marge',
    vsY: 'vs hier', vsW: 'vs semaine passée', vsM: 'vs mêmes jours du mois passé', proj: 'À ce rythme, le mois finira à', noSale: 'Aucune vente aujourd’hui',
    attention: '⚠️ Attention', actions: '🎯 Actions pour demain', fallback: 'suggestions sans IA aujourd’hui',
    collect: 'Appeler pour encaisser (plus d’un mois)', reorder: 'Recommander : en rupture et ça se vend', sleep: 'Dort en stock : promo ou mise en avant', margin_: 'Revoir le prix : marge trop faible', check: 'Corriger les lignes sans coût ou à perte (Reports → aujourd’hui)'}
};
T.en = T.fr;

/* Layout. Telegram lays each line out on its own: a line that mixes Arabic words with Latin names and numbers in
   the middle comes out scrambled. So every line here is either Arabic with numbers at the end, or only Latin names
   (on its own line, under the Arabic text it belongs to). */
// one row = one name (product, customer, or a French label) with its own number: a Latin-only line, always in order
const rowLine = r => r && String(r.label || '').trim() ? `   • ${esc(String(r.label).trim())}${String(r.value ?? '').trim() ? `: ${esc(String(r.value).trim())}` : ''}` : '';
const rowsOf = x => [...(Array.isArray(x.rows) ? x.rows : []), ...(Array.isArray(x.names) ? x.names.map(n => ({label: n})) : [])].slice(0, 6);
function numbers(f, t, wd){
  // each line: an Arabic label, then the numbers at the end (a number in the middle of Arabic words gets moved)
  const cmp = (v, ref) => ref ? ` (${arrow(pc(v, ref)).trim()})` : '';
  const out = [`☀️ <b>${t.title}</b> · ${+f.date.slice(8)}/${+f.date.slice(5, 7)}`, '']; // digits only: a French day name would mix into the Arabic line
  out.push(`<b>${t.today}</b>${f.yesterday.sales ? ` · ${t.vsY}` : ''}`);
  if (f.today.invoices) out.push(`${t.sales}: <b>${short(f.today.sales)}</b>${cmp(f.today.sales, f.yesterday.sales)}`, `${t.profit}: <b>${short(f.today.gross)}</b>`, `${t.margin}: ${f.today.margin}%`, `${t.net}: ${short(f.today.net)}`);
  else out.push(t.noSale);
  out.push('', `<b>${t.week}</b>${f.lastWeekSameDays.sales ? ` · ${t.vsW}` : ''}`, `${t.sales}: <b>${short(f.week.sales)}</b>${cmp(f.week.sales, f.lastWeekSameDays.sales)}`, `${t.profit}: ${short(f.week.gross)}`);
  out.push('', `<b>${t.month}</b>${f.lastMonthSameDays.sales ? ` · ${t.vsM}` : ''}`, `${t.sales}: <b>${short(f.monthToDate.sales)}</b>${cmp(f.monthToDate.sales, f.lastMonthSameDays.sales)}`, `${t.profit}: ${short(f.monthToDate.gross)}`, `${t.margin}: ${f.monthToDate.margin}%`, `${t.proj}: <b>${short(f.monthProjection)}</b>`);
  return out;
}
const items = list => list.flatMap((x, i) => [`${i + 1}. ${esc(x.ar)}`, x.why ? `   ${esc(x.why)}` : '', ...rowsOf(x).map(rowLine)].filter(Boolean));

// the brief without the AI: the numbers, and simple rule-based actions
export function plainBrief(f, lang = 'ar'){
  const t = T[lang] || T.ar, wd = words(lang), out = numbers(f, t, wd), acts = [];
  if (f.todayChecks.length) acts.push({ar: t.check});
  const od = f.overdueOver30.slice(0, 3), so = f.soldOut.filter(p => !p.transit).slice(0, 3), sl = f.sleeping.slice(0, 2), lm = f.lowMargin.slice(0, 2);
  if (od.length) acts.push({ar: t.collect, rows: od.map(d => ({label: d.name, value: `${short(d.owes)}${d.days ? ` · ${d.days} j` : ''}`}))});
  if (so.length) acts.push({ar: t.reorder, rows: so.map(p => ({label: p.name, value: `${p.sold30} vendus / 30 j`}))});
  if (sl.length) acts.push({ar: t.sleep, rows: sl.map(p => ({label: p.name, value: short(p.value)}))});
  if (lm.length) acts.push({ar: t.margin_, rows: lm.map(p => ({label: p.name, value: `marge ${p.margin}%`}))});
  if (acts.length) out.push('', `<b>${t.actions}</b>`, ...items(acts.slice(0, 5)));
  out.push('', `<i>${t.fallback}</i>`);
  return out.join('\n');
}

// the AI writes the words (what stands out, what to watch, what to do); the numbers and the layout stay ours
const SYSTEM = `You are the business developer of OSSEILY GROUP, an appliance and plumbing shop in Madina, Conakry (Guinea). Every day at closing time you brief the owner. You receive the day's facts as JSON, computed from the shop's ERP.
Answer by calling write_brief. The owner reads on a phone, so the layout is strict:
- "headline", "ar" and "why" are short sentences (at most about 8 words) in Lebanese dialect WRITTEN IN ARABIC SCRIPT (حروف عربية). NEVER Arabizi (no "itasel", "bokra"). NO digits, NO Latin letters, NO names inside them.
- Every name and every number goes in "rows": one row = one product, customer or supplier (label, exactly as written in the facts) or one French label such as "Fournisseurs", "Ventes semaine", "Stock dormant", "Marge", with its own short value: 13.09M, 850K, 0%, ↑23%, 3 vendus / 30 j. Never put two names in one row.
Example: {"ar": "اتصل فيهن بكرا ليدفعوا", "why": "الكاش عالق بالدين والموردين بدهم مصاري", "rows": [{"label": "Karim", "value": "13.09M"}, {"label": "Houssam", "value": "7.7M"}, {"label": "Fournisseurs", "value": "44.05M"}]}
- headline: one sentence on what stands out today (in Arabic, no names).
- attention: 0 to 4 points that need attention (lines without cost or at a loss, voided invoices, overdue customers, best sellers sold out, deliveries waiting). Empty if nothing.
- actions: 3 to 5 concrete actions for tomorrow, each tied to a fact (who to call and how much, what to reorder, which stock to promote, which price to review, how to grow a best seller).`;
const ITEM = {type: 'object', properties: {
  ar: {type: 'string', description: 'Short sentence, Arabic script only, no digits, no Latin, no names.'},
  why: {type: 'string', description: 'Optional reason, same rules as ar.'},
  rows: {type: 'array', description: 'One name or label per row, with its own number.', items: {type: 'object', properties: {label: {type: 'string'}, value: {type: 'string'}}, required: ['label']}}
}, required: ['ar']};
const TOOL = {name: 'write_brief', description: 'The words of the daily brief.', input_schema: {type: 'object', properties: {
  headline: {type: 'string', description: 'One short sentence, Arabic script only, no digits, no Latin, no names.'},
  attention: {type: 'array', items: ITEM},
  actions: {type: 'array', items: ITEM}
}, required: ['headline', 'actions']}};

// a text is readable for him when it is written in Arabic letters (names and Latin words go in "names")
// an Arabic sentence reads cleanly only with Arabic letters: no Latin, no digits (those go in rows)
const arabicLine = t => { const s = String(t || ''); return /[\u0600-\u06FF]/.test(s) && !/[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9]/.test(s); };
const allArabic = w => [w.headline, ...[...(w.attention || []), ...(w.actions || [])].flatMap(x => x ? [x.ar, x.why] : [])].filter(t => t != null && String(t).trim() !== '').every(arabicLine);
export async function aiBrief(env, facts, onError = () => {}){
  if (!env.ANTHROPIC_API_KEY){ onError('ANTHROPIC_API_KEY is not set'); return null; }
  const models = [...new Set(['claude-sonnet-5-5', ...claudeModels(env)])];
  const ask = async (model, messages) => {
    // a forced tool call where the model accepts it; otherwise "auto" with the instruction to call write_brief
    const call = free => fetch('https://api.anthropic.com/v1/messages', {method: 'POST', headers: {'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01'},
      body: JSON.stringify({model, max_tokens: 1500, system: SYSTEM + (free ? '\nAlways answer by calling write_brief.' : ''), tools: [TOOL], tool_choice: free ? {type: 'auto'} : {type: 'tool', name: 'write_brief'}, messages})});
    let r = await call(FREE_CHOICE.has(model)), j = await r.json().catch(() => null);
    if (r.status === 400 && /tool_choice/i.test((j && j.error && j.error.message) || '') && !FREE_CHOICE.has(model)){ FREE_CHOICE.add(model); r = await call(true); j = await r.json().catch(() => null); }
    if (!r.ok) throw new Error(`${model} ${r.status}: ${(j && j.error && j.error.message) || ''}`.slice(0, 300));
    const use = ((j && j.content) || []).find(b => b.type === 'tool_use');
    if (!use || !use.input || !Array.isArray(use.input.actions)) throw new Error(`${model}: no brief in the answer`);
    return use;
  };
  for (const model of models){
    try {
      const first = [{role: 'user', content: 'Facts of the day (JSON):\n' + JSON.stringify(facts)}];
      const use = await ask(model, first);
      if (allArabic(use.input)) return use.input;
      // written in Latin letters (Arabizi): one more try, told exactly what was wrong
      onError(`${model}: Latin or digits in the Arabic sentences, asked again`);
      const again = await ask(model, [...first, {role: 'assistant', content: [use]}, {role: 'user', content: [{type: 'tool_result', tool_use_id: use.id, content: 'Rejected: some "headline", "ar" or "why" texts contain Latin letters or digits (or are written in Arabizi). Call write_brief again: those texts in Arabic letters only (حروف عربية), short, with no digits and no names; every name and every number goes in "rows" (one name per row, with its value).', is_error: true}]}]);
      if (allArabic(again.input)) return again.input;
      onError(`${model}: still Latin or digits in the Arabic sentences`);
    } catch (e){ onError(e.message); }
  }
  return null;
}
export function renderBrief(f, words_, lang = 'ar'){
  const t = T[lang] || T.ar, wd = words(lang), out = numbers(f, t, wd);
  if (words_.headline) out.splice(2, 0, esc(words_.headline), '');
  const att = (words_.attention || []).filter(x => x && x.ar).slice(0, 4), act = (words_.actions || []).filter(x => x && x.ar).slice(0, 5);
  if (att.length) out.push('', `<b>${t.attention}</b>`, ...items(att));
  if (act.length) out.push('', `<b>${t.actions}</b>`, ...items(act));
  return out.join('\n');
}
