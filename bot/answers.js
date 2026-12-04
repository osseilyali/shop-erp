// What the bot replies. Every number comes from core.js (the same calculations as the app); the AI only
// decides which question was asked and which product, customer or period it is about.
import { sum, money, qtyFmt, todayStr, invNoS } from '../core.js';
import { findProduct, findCustomer } from './match.js';

const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
const gnf = n => money(n).replace(/,/g, ' ');
const qty = n => qtyFmt(n).replace(/,/g, ' ');
const MAX_LINES = 12;

/* ----- numbers inside Arabic text -----
   Telegram lays an Arabic line out right to left, and a number written 6 775 000 is then three separate "words"
   shown as 000 775 6. Two invisible fixes: no-break spaces between digit groups (the number also never wraps), and,
   in a message with Arabic, a left-to-right mark before each number so it reads as one block with what follows
   (6 775 000 GNF). If that mark would make an Arabic line start as a left-to-right one, a right-to-left mark in front
   keeps the line aligned to the right. HTML tags are left untouched. */
const NUM = /[-−+]?\$?\d+(?:[   ,.:\/]\d+)*/g;
const AR = /[؀-ۿ]/;
const STRONG = /[A-Za-zÀ-ɏ؀-ۿ‎]/;
const textOf = line => line.replace(/<[^>]*>/g, '');
export function rtlSafe(text){
  const s = String(text ?? '').replace(/(\d)[  ](?=\d{3}(?!\d))/g, '$1 ');
  if (!AR.test(s)) return s;
  return s.split('\n').map(line => {
    if (!AR.test(line)) return line;
    const out = line.split(/(<[^>]*>)/).map((part, i) => i % 2 ? part : part.replace(NUM, (m, off, str) =>
      /[A-Za-zÀ-ɏ\d‎#&_\-]/.test(str[off - 1] || '') ? m : '‎' + m)).join('');
    const was = (textOf(line).match(STRONG) || [''])[0], now = (textOf(out).match(STRONG) || [''])[0];
    return AR.test(was) && now === '‎' ? '‏' + out : out;
  }).join('\n');
}

/* ----- words in each language (Arabic is written the way it is said in Lebanon, kept simple) ----- */
const W = {
  ar: {
    days: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], // dates are technical: French, as everywhere in the shop
    today: 'اليوم', yesterday: 'مبارح', this_week: 'هالجمعة', last_week: 'الجمعة الماضية', this_month: 'هالشهر', last_month: 'الشهر الماضي', this_year: 'هالسنة', all: 'من الأول لهلّق',
    sales: 'المبيعات', invoices: n => `${n} facture${n === 1 ? '' : 's'}`, comma: '، ', cogs: 'كلفة البضاعة', gross: 'الربح الإجمالي', expenses: 'المصاريف', net: 'صافي الربح', cashIn: 'المقبوض',
    noSales: 'ما في مبيعات', inStock: 'بالمخزن', kept: n => `${n} محجوزة للزباين`, free: n => `${n} متاحة`, price: 'سعر البيع', avg: 'متوسط الكلفة', special: 'طلبية خاصة، ما إلها مخزون',
    noProduct: q => `ما لقيت منتج بهالاسم${q ? `: «${esc(q)}»` : ''}.`, more: n => `… و${n} غيرن`,
    owes: 'عليه', credit: 'إلو عندنا (دفع زيادة)', settled: 'ما عليه شي', unpaid: 'factures مش مدفوعة', lastPay: 'آخر دفعة', noCustomer: q => `ما لقيت زبون بهالاسم${q ? `: «${esc(q)}»` : ''}.`,
    debtors: 'الزباين اللي عليهم مصاري', totalOwed: 'المجموع', nobodyOwes: 'ما في حدا عليه مصاري. 👍',
    weOwe: 'علينا لـ', suppliersOwed: 'شو علينا للموردين', noSupplier: q => `ما لقيت مورّد بهالاسم${q ? `: «${esc(q)}»` : ''}.`, weOweNothing: 'ما علينا شي لحدا.', supSettled: 'ما علينا شي',
    money: 'المصاري بالحسابات', totalGnf: 'المجموع بالفرنك',
    toDeliver: 'ناطرين تسليم', nothingToDeliver: 'كل البضاعة مسلّمة، ما في شي ناطر. ✅', soldOn: 'انباعت',
    low: 'بضاعة قرّبت تخلص', noLow: 'ما في بضاعة ناقصة. ✅', left: 'باقي',
    recent: 'آخر المبيعات', paid: 'مدفوعة', partly: 'مدفوع قسم', unpaidOne: 'مش مدفوعة', voided: 'ملغاة',
    best: 'الأكثر مبيعاً', expList: 'المصاريف', noExp: 'ما في مصاريف',
    recordLater: 'بالصوت فيي سجّل بيع، مصروف، دفعة من زبون، تسليم، شراء بضاعة، دفعة لمورّد، تحويل بين الحسابات، وصول بضاعة، سعر الدولار، منتج جديد، تغيير سعر وتصحيح مخزن. هيدا (تعديل أو إلغاء facture قديمة، مرتجع…) سجّلو من التطبيق هلّق. 🙏',
    unclear: 'ما فهمت عليك منيح. جرّب تسأل مثلاً: «قدّيش بعنا اليوم؟» أو «قدّيش باقي برادات LG؟» أو «قدّيش عليه محمد؟»',
    heard: 'سمعت'
  },
  fr: {
    days: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
    today: "Aujourd'hui", yesterday: 'Hier', this_week: 'Cette semaine', last_week: 'La semaine dernière', this_month: 'Ce mois-ci', last_month: 'Le mois dernier', this_year: 'Cette année', all: 'Depuis le début',
    sales: 'Ventes', invoices: n => `${n} facture${n === 1 ? '' : 's'}`, cogs: 'Coût des marchandises', gross: 'Bénéfice brut', expenses: 'Dépenses', net: 'Bénéfice net', cashIn: 'Encaissé',
    comma: ', ', noSales: 'Aucune vente', inStock: 'En stock', kept: n => `${n} réservé${n === '1' ? '' : 's'} pour des clients`, free: n => `${n} libre${n === '1' ? '' : 's'}`, price: 'Prix', avg: 'Coût moyen', special: 'commande spéciale, pas de stock',
    noProduct: q => `Aucun produit trouvé${q ? ` pour « ${esc(q)} »` : ''}.`, more: n => `… et ${n} autre${n === 1 ? '' : 's'}`,
    owes: 'Doit', credit: 'A une avance', settled: 'Ne doit rien', unpaid: 'Factures impayées', lastPay: 'Dernier paiement', noCustomer: q => `Aucun client trouvé${q ? ` pour « ${esc(q)} »` : ''}.`,
    debtors: 'Clients qui doivent de l’argent', totalOwed: 'Total', nobodyOwes: 'Personne ne doit d’argent. 👍',
    weOwe: 'On doit à', suppliersOwed: 'Ce qu’on doit aux fournisseurs', noSupplier: q => `Aucun fournisseur trouvé${q ? ` pour « ${esc(q)} »` : ''}.`, weOweNothing: 'On ne doit rien à personne.', supSettled: 'On ne lui doit rien',
    money: 'Argent dans les comptes', totalGnf: 'Total en GNF',
    toDeliver: 'En attente de livraison', nothingToDeliver: 'Tout est livré, rien en attente. ✅', soldOn: 'vendu le',
    low: 'Stock bas', noLow: 'Aucun produit en stock bas. ✅', left: 'reste',
    recent: 'Dernières ventes', paid: 'payée', partly: 'payée en partie', unpaidOne: 'impayée', voided: 'annulée',
    best: 'Meilleures ventes', expList: 'Dépenses', noExp: 'Aucune dépense',
    recordLater: 'Par la voix je peux enregistrer une vente, une dépense, un paiement client, une livraison, un achat, un paiement fournisseur, un transfert entre comptes, une arrivée de marchandise, le taux du dollar, un nouveau produit, un prix et une correction de stock. Pour le reste (ancienne facture, retour…), utilisez l’application pour l’instant. 🙏',
    unclear: 'Je n’ai pas bien compris. Essayez par exemple : « Combien on a vendu aujourd’hui ? », « Combien il reste de frigos LG ? » ou « Combien doit Mamadou ? »',
    heard: 'Entendu'
  }
};
W.en = {...W.fr,
  days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  today: 'Today', yesterday: 'Yesterday', this_week: 'This week', last_week: 'Last week', this_month: 'This month', last_month: 'Last month', this_year: 'This year', all: 'Since the start',
  sales: 'Sales', invoices: n => `${n} invoice${n === 1 ? '' : 's'}`, cogs: 'Cost of goods', gross: 'Gross profit', expenses: 'Expenses', net: 'Net profit', cashIn: 'Money received',
  noSales: 'No sales', inStock: 'In stock', kept: n => `${n} kept for customers`, free: n => `${n} free`, price: 'Price', avg: 'Average cost', special: 'special order, no stock',
  noProduct: q => `No product found${q ? ` for “${esc(q)}”` : ''}.`, more: n => `… and ${n} more`,
  owes: 'Owes', credit: 'Has paid in advance', settled: 'Owes nothing', unpaid: 'Unpaid invoices', lastPay: 'Last payment', noCustomer: q => `No customer found${q ? ` for “${esc(q)}”` : ''}.`,
  debtors: 'Customers who owe money', totalOwed: 'Total', nobodyOwes: 'Nobody owes money. 👍',
  weOwe: 'We owe', suppliersOwed: 'What we owe suppliers', noSupplier: q => `No supplier found${q ? ` for “${esc(q)}”` : ''}.`, weOweNothing: 'We owe nothing to anyone.', supSettled: 'We owe them nothing',
  money: 'Money in the accounts', totalGnf: 'Total in GNF',
  toDeliver: 'Waiting for delivery', nothingToDeliver: 'Everything is delivered. ✅', soldOn: 'sold',
  low: 'Low stock', noLow: 'Nothing is low. ✅', left: 'left',
  recent: 'Latest sales', paid: 'paid', partly: 'partly paid', unpaidOne: 'unpaid', voided: 'void',
  best: 'Best sellers', expList: 'Expenses', noExp: 'No expenses',
  recordLater: 'By voice I can record a sale, an expense, a customer payment, a delivery, a purchase, a supplier payment, a transfer between accounts, goods arriving, the dollar rate, a new product, a price change and a stock correction. For anything else (old invoice, return…), please use the app for now. 🙏',
  unclear: 'I didn’t quite get that. Try: “How much did we sell today?”, “How many LG fridges are left?” or “How much does Mamadou owe?”',
  heard: 'Heard'
};
export const words = lang => W[lang] || W.ar;

// Technical names in French: expense categories and the shop's standard accounts (names the owner typed himself stay as they are).
const CAT_FR = {'Rent': 'Loyer', 'Salaries': 'Salaires', 'Transport & fuel': 'Transport et carburant', 'Electricity & generator': 'Électricité et groupe', 'Phone & internet': 'Téléphone et internet', 'Taxes & fees': 'Taxes et frais', 'Repairs & maintenance': 'Réparations et entretien', 'Meals': 'Repas', 'Other': 'Autre', 'Bank & mobile money fees': 'Frais bancaires et mobile money', 'Cash count difference': 'Écart de caisse'};
const ACC_FR = {'Cash box': 'Caisse', 'Home safe': 'Coffre (maison)', 'Bank account': 'Banque', 'US dollars': 'Dollars US', 'Bank': 'Banque'};
export const catFr = c => CAT_FR[c] || c;
export const accFr = name => ACC_FR[String(name || '').trim()] || name;

/* ----- dates and periods ----- */
const shift = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const dow = d => new Date(d + 'T12:00:00Z').getUTCDay();
const dayLabel = (d, w) => `${w.days[dow(d)]} ${+d.slice(8)}/${+d.slice(5, 7)}`;
export function period(p = {}, today = todayStr()){
  const kind = p.period || 'today';
  const monday = shift(today, -((dow(today) + 6) % 7));
  const lastMonth = (() => { const [y, m] = today.slice(0, 7).split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; })();
  switch (kind){
    case 'yesterday': { const d = shift(today, -1); return {kind, pred: x => x === d, from: d}; }
    case 'this_week': return {kind, pred: x => x >= monday && x <= today, from: monday};
    case 'last_week': { const a = shift(monday, -7), b = shift(monday, -1); return {kind, pred: x => x >= a && x <= b, from: a, to: b}; }
    case 'this_month': return {kind, pred: x => x.slice(0, 7) === today.slice(0, 7)};
    case 'last_month': return {kind, pred: x => x.slice(0, 7) === lastMonth};
    case 'this_year': return {kind, pred: x => x.slice(0, 4) === today.slice(0, 4)};
    case 'all': return {kind, pred: () => true};
    case 'day': if (/^\d{4}-\d{2}-\d{2}$/.test(p.date || '') && p.date <= today) return {kind, pred: x => x === p.date, from: p.date}; return {kind: 'today', pred: x => x === today, from: today};
    default: return {kind: 'today', pred: x => x === today, from: today};
  }
}
const periodTitle = (pr, w) => pr.kind === 'day' ? dayLabel(pr.from, w) : pr.kind === 'today' || pr.kind === 'yesterday' ? `${w[pr.kind]} (${dayLabel(pr.from, w)})` : w[pr.kind];

/* ----- finding things by name ----- */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
function search(obj, ids, q, fields){
  const hit = (ids || []).filter(id => obj[id]);
  if (hit.length) return hit;
  const words = norm(q).split(' ').filter(w => w.length > 1);
  if (!words.length) return [];
  return Object.keys(obj).filter(id => { const t = norm(fields(obj[id])); return words.every(w => t.includes(w)); });
}
const prodName = p => [p.name, p.brand, p.sku].filter(Boolean).join(' · ');

/* ----- the detailed report: each invoice with its profit, lines to check, money in and out ----- */
const DET = {
  ar: {inv: 'الفواتير', voided: n => `${n} فاتورة ملغاة`, check: 'لازم تتشيّك', loss: 'انباعت بخسارة', low: 'ربح أقل من 5%', nocost: 'ما في كلفة مسجّلة، الربح مش صحيح', credit: 'انباع بالدين', debts: 'ديون قديمة انقبضت', exp: 'المصاريف', onCredit: 'دين', more: n => `… و${n} فواتير كمان (التفاصيل بالتطبيق: Reports)`},
  fr: {inv: 'Factures', voided: n => `${n} facture${n > 1 ? 's' : ''} annulée${n > 1 ? 's' : ''}`, check: 'À vérifier', loss: 'vendu à perte', low: 'marge sous 5 %', nocost: 'aucun coût enregistré, bénéfice faux', credit: 'Vendu à crédit', debts: 'Anciennes dettes encaissées', exp: 'Dépenses', onCredit: 'crédit', more: n => `… et ${n} autres factures (détail dans l’application : Reports)`},
  en: {inv: 'Invoices', voided: n => `${n} voided invoice${n > 1 ? 's' : ''}`, check: 'To check', loss: 'sold at a loss', low: 'margin under 5%', nocost: 'no cost recorded, profit overstated', credit: 'Sold on credit', debts: 'Old debts collected', exp: 'Expenses', onCredit: 'credit', more: n => `… and ${n} more invoices (details in the app: Reports)`}
};
function reportDetail(S, D, core, pr, lang){
  const t = DET[lang] || DET.ar, out = [], flags = [];
  const sales = D.sales.filter(s => pr.pred(s.date)), live = sales.filter(s => !s.void).reverse(), voids = sales.filter(s => s.void);
  if (live.length){
    out.push(`🧾 <b>${t.inv}</b>`);
    for (const s of live.slice(0, 15)){
      const sh = s.subtotal > 0 ? s.total / s.subtotal : 1, profit = s.total - s.cogs, left = Math.max(0, s.total - (s.paid || 0));
      const items = s.items.map(i => {
        const rev = i.qty * i.price * sh, cost = i.qty * (+i.cost || 0);
        const f = !(+i.cost > 0) && rev > 0 ? ['⚠️', t.nocost] : rev - cost < -0.5 ? ['🔴', t.loss] : rev > 0 && (rev - cost) / rev < 0.05 ? ['🟠', t.low] : null;
        if (f) flags.push(`${f[0]} ${esc(i.name)} (${invNoS(s)}): ${f[1]}`);
        return `${f ? f[0] + ' ' : ''}${esc(i.name)} × ${qty(i.qty)}`;
      }).join(', ');
      out.push(`• ${invNoS(s)} · ${esc(core.custName(s))} · ${items}\n   ${gnf(s.total)} → <b>${gnf(profit)}</b>${s.total > 0 ? ` (${Math.round(profit / s.total * 1000) / 10}%)` : ''}${left > 0.5 ? ` · ${t.onCredit} ${gnf(left)}` : ''}`);
    }
    if (live.length > 15) out.push(t.more(live.length - 15));
  }
  if (voids.length) out.push(`🚫 ${t.voided(voids.length)}: ${voids.slice(0, 6).map(s => invNoS(s)).join(', ')}`);
  if (flags.length) out.push('', `⚠️ <b>${t.check}</b>`, ...flags.slice(0, 10));
  const credit = sum(live, s => Math.max(0, s.total - (s.paid || 0))), pays = D.payments.filter(p => !p.void && pr.pred(p.date));
  const ex = [...D.expenses, ...(D.extraCosts || [])].filter(e => !e.void && pr.pred(e.date));
  out.push('', `${t.credit}: ${gnf(credit)} · ${t.debts}: ${gnf(sum(pays, p => p.amount))}`);
  if (ex.length) out.push(`${t.exp}: ${ex.slice(0, 8).map(e => `${esc(catFr(e.category || '—'))} ${gnf(e.amount)}`).join(' · ')}`);
  return out;
}

/* ----- the answers ----- */
export function answer(fn, args, ctx){
  const {S, D, core, today} = ctx, w = words(args.lang), out = [];
  const more = (list, n = MAX_LINES) => list.length > n ? [w.more(list.length - n)] : [];
  switch (fn){
    case 'report': {
      const pr = period(args, today), st = core.periodStats(D, x => pr.pred(x));
      out.push(`📊 <b>${esc(periodTitle(pr, w))}</b>`);
      if (!st.count && !st.expenses) { out.push(w.noSales + '.'); break; }
      out.push(`${w.sales}: <b>${gnf(st.revenue)} GNF</b> (${w.invoices(st.count)})`, `${w.cogs}: ${gnf(st.cogs)}`, `${w.gross}: <b>${gnf(st.gross)}</b>${st.revenue > 0 ? ` (${Math.round(st.gross / st.revenue * 1000) / 10}%)` : ''}`, `${w.expenses}: ${gnf(st.expenses)}`, `${w.net}: <b>${gnf(st.net)} GNF</b>`, `${w.cashIn}: ${gnf(st.cashIn)} GNF`);
      if (args.detailed) out.push('', ...reportDetail(S, D, core, pr, args.lang));
      break;
    }
    case 'best_sellers': {
      const pr = period(args, today), agg = {};
      for (const s of D.sales) if (!s.void && pr.pred(s.date)) for (const i of s.items){ const k = i.productId || i.name; const a = agg[k] || (agg[k] = {name: i.name, qty: 0, rev: 0, profit: 0}); a.qty += i.qty; a.rev += i.qty * i.price; a.profit += i.qty * (i.price - i.cost); }
      const rows = Object.entries(agg).sort((a, b) => b[1].rev - a[1].rev);
      out.push(`🏆 <b>${w.best} · ${esc(periodTitle(pr, w))}</b>`);
      if (!rows.length) { out.push(w.noSales + '.'); break; }
      rows.slice(0, 8).forEach(([k, a], n) => { const p = S.products[k]; out.push(`${n + 1}. ${esc(p ? prodName(p) : a.name)} · ${qty(a.qty)} · ${gnf(a.rev)} (${w.gross.toLowerCase()} ${gnf(a.profit)})`); });
      break;
    }
    case 'expenses': {
      const pr = period(args, today), st = core.periodStats(D, x => pr.pred(x)), byCat = {};
      for (const e of st.ex){ const c = catFr(e.category || '—'); byCat[c] = (byCat[c] || 0) + e.amount; }
      out.push(`🧾 <b>${w.expList} · ${esc(periodTitle(pr, w))}</b>`);
      if (!st.ex.length) { out.push(w.noExp + '.'); break; }
      Object.entries(byCat).sort((a, b) => b[1] - a[1]).forEach(([c, v]) => out.push(`• ${esc(c)}: ${gnf(v)}`));
      out.push(`<b>${w.totalOwed}: ${gnf(st.expenses)} GNF</b>`);
      break;
    }
    case 'stock': {
      // the AI's ids first; otherwise the same forgiving search as for sales (spelling, plural, Arabic/French words)
      let ids = (args.product_ids || []).filter(id => S.products[id] && S.products[id].active !== false);
      if (!ids.length){ const f = findProduct(S, {query: args.query}, ((S.bot || {}).aliases || {}).products); ids = f.id ? [f.id] : f.options || []; }
      if (!ids.length) { out.push(w.noProduct(args.query)); break; }
      ids.slice(0, MAX_LINES).forEach(id => {
        const p = S.products[id], x = D.prod[id] || {stock: 0, reserved: 0, avail: 0, avg: 0};
        if (p.special) { out.push(`📦 <b>${esc(prodName(p))}</b>\n${w.special}`); return; }
        const kept = x.reserved ? ` (${w.kept(qty(x.reserved))}${w.comma}${w.free(qty(x.avail))})` : '';
        out.push(`📦 <b>${esc(prodName(p))}</b>\n${w.inStock}: <b>${qty(x.stock)}</b>${kept}${+p.price ? `\n${w.price}: ${gnf(p.price)}` : ''}${x.avg ? ` · ${w.avg}: ${gnf(x.avg)}` : ''}`);
      });
      out.push(...more(ids));
      break;
    }
    case 'low_stock': {
      const ids = Object.keys(S.products).filter(id => { const p = S.products[id], x = D.prod[id]; if (!p || !x || p.active === false || p.special) return false; const min = +p.min || 0; return min > 0 ? x.avail <= min : (x.moves > 0 && x.avail <= 0); })
        .sort((a, b) => D.prod[a].avail - D.prod[b].avail);
      out.push(`⚠️ <b>${w.low}</b>`);
      if (!ids.length) { out.push(w.noLow); break; }
      ids.slice(0, MAX_LINES).forEach(id => out.push(`• ${esc(prodName(S.products[id]))}: ${w.left} ${qty(D.prod[id].avail)}`));
      out.push(...more(ids));
      break;
    }
    case 'customer': {
      const f = findCustomer(S, {id: args.customer_id, name: args.query}, ((S.bot || {}).aliases || {}).customers);
      const ids = f.id ? [f.id] : f.options || [];
      if (!ids.length) { out.push(w.noCustomer(args.query)); break; }
      ids.slice(0, 3).forEach(id => {
        const c = S.customers[id], bal = D.custBal[id] || 0;
        out.push(`👤 <b>${esc(c.name)}</b>${c.phone ? ` · ${esc(c.phone)}` : ''}`);
        out.push(bal > 0.5 ? `${w.owes}: <b>${gnf(bal)} GNF</b>` : bal < -0.5 ? `${w.credit}: <b>${gnf(-bal)} GNF</b>` : w.settled);
        const unpaid = D.sales.filter(s => !s.void && s.customerId === id && (D.invRemain[s.id] || 0) > 0.5).sort((a, b) => a.date < b.date ? -1 : 1);
        if (unpaid.length) out.push(`${w.unpaid}:\n` + unpaid.slice(0, 6).map(s => `• ${invNoS(s)} (${dayLabel(s.date, w)}): ${gnf(D.invRemain[s.id])}`).join('\n') + (unpaid.length > 6 ? `\n${w.more(unpaid.length - 6)}` : ''));
        const pays = D.payments.filter(p => !p.void && p.customerId === id).sort((a, b) => a.date < b.date ? 1 : -1);
        if (pays.length) out.push(`${w.lastPay}: ${gnf(pays[0].amount)} · ${dayLabel(pays[0].date, w)}`);
      });
      break;
    }
    case 'debtors': {
      const rows = Object.entries(D.custBal).filter(([id, b]) => b > 0.5 && S.customers[id]).sort((a, b) => b[1] - a[1]);
      out.push(`💳 <b>${w.debtors}</b>`);
      if (!rows.length) { out.push(w.nobodyOwes); break; }
      rows.slice(0, MAX_LINES).forEach(([id, b], n) => out.push(`${n + 1}. ${esc(S.customers[id].name)}: ${gnf(b)}`));
      out.push(...more(rows), `<b>${w.totalOwed}: ${gnf(sum(rows, r => r[1]))} GNF</b>`);
      break;
    }
    case 'supplier': {
      if (args.supplier_id || args.query){
        const ids = search(S.suppliers, args.supplier_id ? [args.supplier_id] : [], args.query, x => x.name);
        if (!ids.length) { out.push(w.noSupplier(args.query)); break; }
        ids.slice(0, 3).forEach(id => { const b = D.supBal[id] || 0; out.push(`🏪 <b>${esc(S.suppliers[id].name)}</b>\n${b > 0.5 ? `${w.weOwe} ${esc(S.suppliers[id].name)}: <b>${gnf(b)} GNF</b>` : w.supSettled}`); });
        break;
      }
      const rows = Object.entries(D.supBal).filter(([id, b]) => b > 0.5 && S.suppliers[id]).sort((a, b) => b[1] - a[1]);
      out.push(`🏪 <b>${w.suppliersOwed}</b>`);
      if (!rows.length) { out.push(w.weOweNothing); break; }
      rows.slice(0, MAX_LINES).forEach(([id, b]) => out.push(`• ${esc(S.suppliers[id].name)}: ${gnf(b)}`));
      out.push(...more(rows), `<b>${w.totalOwed}: ${gnf(sum(rows, r => r[1]))} GNF</b>`);
      break;
    }
    case 'money': {
      const accs = Object.entries(S.accounts).filter(([id, a]) => a.active !== false && D.acc[id] && (!args.account_id || id === args.account_id));
      out.push(`💰 <b>${w.money}</b>`);
      accs.forEach(([id, a]) => { const x = D.acc[id]; out.push(`• ${esc(accFr(a.name))}: <b>${x.cur === 'USD' ? '$' + qty(Math.round(x.bal * 100) / 100) : gnf(x.bal) + ' GNF'}</b>`); });
      if (accs.length > 1) out.push(`${w.totalGnf}: <b>${gnf(sum(accs.filter(([id]) => D.acc[id].cur !== 'USD'), ([id]) => D.acc[id].bal))} GNF</b>`);
      break;
    }
    case 'deliveries': {
      const list = D.sales.filter(s => !s.void && s.pending > 0 && (!args.customer_id || s.customerId === args.customer_id)).sort((a, b) => a.date < b.date ? -1 : 1);
      out.push(`🚚 <b>${w.toDeliver}</b>`);
      if (!list.length) { out.push(w.nothingToDeliver); break; }
      list.slice(0, MAX_LINES).forEach(s => out.push(`• ${esc(core.custName(s))} · ${invNoS(s)} (${w.soldOn} ${dayLabel(s.date, w)}): ${esc(s.items.filter(i => i.pending > 0).map(i => `${i.name} × ${qty(i.pending)}`).join(', '))}`));
      out.push(...more(list));
      break;
    }
    case 'recent_sales': {
      const n = Math.min(Math.max(+args.count || 5, 1), MAX_LINES);
      const list = D.sales.filter(s => !args.customer_id || s.customerId === args.customer_id).sort((a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : String(b.at || '').localeCompare(String(a.at || ''))).slice(0, n);
      out.push(`🧾 <b>${w.recent}</b>`);
      if (!list.length) { out.push(w.noSales + '.'); break; }
      list.forEach(s => { const st = s.void ? w.voided : s.balance <= 0.5 ? w.paid : s.paid > 0 ? w.partly : w.unpaidOne; out.push(`• ${invNoS(s)} · ${dayLabel(s.date, w)} · ${esc(core.custName(s))}: ${gnf(s.total)} (${st})`); });
      break;
    }
    case 'record_request': out.push(w.recordLater); break;
    default: out.push(w.unclear);
  }
  return out.join('\n');
}
export { esc, dayLabel, shift };
