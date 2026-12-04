// The daily brief at closing time (17:30 in Conakry): the numbers of the day, the week and the month, what
// needs attention, and a few actions — written by the AI acting as the shop's business developer, from facts
// computed here (it adds no number of its own). Without the AI, the same facts go out with simple suggestions.
import { sum, invNoS } from '../core.js';
import { esc, words } from './answers.js';
import { claudeModels } from './claude.js';

const DAY = 86400000;
const iso = t => new Date(t).toISOString().slice(0, 10);
const shift = (d, n) => iso(Date.parse(d + 'T12:00:00Z') + n * DAY);
const g = n => Math.round(n || 0).toLocaleString('en-US').replace(/,/g, ' ');
const pc = (a, b) => b ? Math.round((a - b) / Math.abs(b) * 100) : null;
const prodName = p => [p.name, p.brand, p.sku].filter(Boolean).join(' · ');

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

const T = {
  ar: {title: d => `☀️ <b>ملخّص اليوم · ${d}</b>`, today: 'اليوم', week: 'الأسبوع', month: 'الشهر', vsY: 'مقابل مبارح', vsW: 'مقابل الأسبوع الماضي', vsM: 'مقابل نفس الأيام من الشهر الماضي',
    sales: 'مبيعات', profit: 'ربح', net: 'صافي', proj: 'إذا كمّلنا هيك، الشهر بيسكّر على', actions: '🎯 <b>اقتراحات</b>', attention: '⚠️ <b>انتبه</b>', noSale: 'ما في مبيعات اليوم.',
    collect: (n, a) => `اتصل بـ ${n} يدفع (عليه ${a})`, reorder: (n, q) => `اطلب ${n}: خلص وانباع منو ${q} بآخر 30 يوم`, sleep: (n, v) => `${n} واقف بالمخزن (${v} GNF): اعمل عرض أو حطّو قدّام`, margin: (n, m) => `راجع سعر ${n}: الربح ${m}% بس`, check: 'صحّح البنود اللي بلا كلفة أو بخسارة (Reports ← اليوم)', fallback: '(الاقتراحات بدون AI اليوم)'},
  fr: {title: d => `☀️ <b>Le point du jour · ${d}</b>`, today: 'Aujourd’hui', week: 'Semaine', month: 'Mois', vsY: 'vs hier', vsW: 'vs semaine passée', vsM: 'vs mêmes jours du mois passé',
    sales: 'ventes', profit: 'bénéfice', net: 'net', proj: 'À ce rythme, le mois finira à', actions: '🎯 <b>Actions</b>', attention: '⚠️ <b>Attention</b>', noSale: 'Aucune vente aujourd’hui.',
    collect: (n, a) => `Appeler ${n} pour encaisser (${a})`, reorder: (n, q) => `Recommander ${n} : en rupture, ${q} vendus en 30 jours`, sleep: (n, v) => `${n} dort en stock (${v} GNF) : promo ou mise en avant`, margin: (n, m) => `Revoir le prix de ${n} : marge ${m} %`, check: 'Corriger les lignes sans coût ou à perte (Reports → aujourd’hui)', fallback: '(suggestions sans IA aujourd’hui)'}
};
T.en = T.fr;
const arrow = v => v == null ? '' : ` (${v >= 0 ? '↑' : '↓'}${Math.abs(v)}%)`;

// the brief without the AI: the facts, and simple rule-based actions
export function plainBrief(f, lang = 'ar'){
  const t = T[lang] || T.ar, wd = words(lang), out = [t.title(`${wd.days[(f.weekday + 1) % 7]} ${+f.date.slice(8)}/${+f.date.slice(5, 7)}`)];
  out.push(f.today.invoices ? `<b>${t.today}</b>: ${t.sales} ${g(f.today.sales)}${arrow(pc(f.today.sales, f.yesterday.sales))} · ${t.profit} ${g(f.today.gross)} (${f.today.margin}%) · ${t.net} ${g(f.today.net)}` : `<b>${t.today}</b>: ${t.noSale}`);
  out.push(`<b>${t.week}</b>: ${t.sales} ${g(f.week.sales)}${arrow(pc(f.week.sales, f.lastWeekSameDays.sales))} · ${t.profit} ${g(f.week.gross)}`);
  out.push(`<b>${t.month}</b>: ${t.sales} ${g(f.monthToDate.sales)}${arrow(pc(f.monthToDate.sales, f.lastMonthSameDays.sales))} · ${t.profit} ${g(f.monthToDate.gross)} · ${t.proj} ${g(f.monthProjection)}`);
  const acts = [];
  if (f.todayChecks.length) acts.push(t.check);
  for (const d of f.overdueOver30.slice(0, 2)) acts.push(t.collect(esc(d.name), g(d.owes)));
  for (const p of f.soldOut.filter(p => !p.transit).slice(0, 2)) acts.push(t.reorder(esc(p.name), p.sold30));
  for (const p of f.sleeping.slice(0, 1)) acts.push(t.sleep(esc(p.name), g(p.value)));
  for (const p of f.lowMargin.slice(0, 1)) acts.push(t.margin(esc(p.name), p.margin));
  if (acts.length) out.push('', t.actions, ...acts.slice(0, 5).map((a, i) => `${i + 1}. ${a}`));
  return out.join('\n');
}

const SYSTEM = `You are the business developer of OSSEILY GROUP, an appliance and plumbing shop in Madina, Conakry (Guinea). Every day at closing time you brief the owner on Telegram.
Write in Lebanese Arabic, but write product names, customer names and every number in Latin letters and digits, with French words for technical terms (facture, stock, marge, crédit…). Amounts in GNF with spaces between thousands (e.g. 6 775 000).
Use ONLY the facts given in JSON. Never invent a number, a product or a customer. If a comparison is missing (no data), skip it.
Format (Telegram HTML: only <b> and <i>, no markdown, no tables), at most about 18 short lines:
1. A title line: ☀️ <b>ملخّص اليوم · day date</b>
2. Today: sales, profit and margin, net, compared with yesterday and with the same day last week; one short line on what stands out.
3. Week and month to date, compared with last week / the same days last month, and the month-end projection.
4. ⚠️ <b>انتبه</b> — only if there is something: lines to check today (no cost / loss), voided invoices, overdue customers, best sellers that are sold out, deliveries waiting.
5. 🎯 <b>اقتراحات</b> — 3 to 5 concrete, numbered actions for tomorrow, each tied to a fact (who to call to collect and how much, what to reorder, what sleeping stock to push with a promotion, which price to review because the margin is low, how to grow a best seller). Think like a business developer: protect cash, grow profit, not just sales.
Be direct and warm, no greetings paragraph, no closing paragraph.`;

export async function aiBrief(env, facts){
  if (!env.ANTHROPIC_API_KEY) return null;
  const models = [...new Set(['claude-sonnet-5-5', ...claudeModels(env)])];
  for (const model of models){
    const r = await fetch('https://api.anthropic.com/v1/messages', {method: 'POST', headers: {'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01'},
      body: JSON.stringify({model, max_tokens: 1200, system: SYSTEM, messages: [{role: 'user', content: 'Facts of the day (JSON):\n' + JSON.stringify(facts)}]})}).catch(() => null);
    const j = r && await r.json().catch(() => null);
    if (r && r.ok){
      const text = ((j && j.content) || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
      // only <b> and <i> are kept, everything else is escaped, so Telegram never rejects the message
      if (text) return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/&lt;(\/?)(b|i)&gt;/g, '<$1$2>');
    }
  }
  return null;
}
