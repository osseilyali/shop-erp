// Recording by voice: the AI's understanding becomes a draft that is checked like the app checks it, shown to the
// owner as a card, and saved only when he taps ✅. Records are written exactly the way the app writes them.
import { sum, r3, money, qtyFmt, todayStr, invNo, invNoS, EXP_CATS } from '../core.js';
import { esc, dayLabel, words, catFr, accFr } from './answers.js';
import { findProduct, findCustomer } from './match.js';

const gnf = n => money(n).replace(/,/g, ' ');
const qty = n => qtyFmt(n).replace(/,/g, ' ');
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
const prodName = p => [p.name, p.brand, p.sku].filter(Boolean).join(' · ');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const n = v => { const x = typeof v === 'string' ? Number(v.replace(/[\s,]/g, '')) : Number(v); return isFinite(x) ? x : NaN; };

/* ----- words for the cards ----- */
const R = {
  ar: {
    confirm: 'تأكيد؟', save: '✅ سجّل', cancel: '❌ إلغاء', undo: '↩️ تراجع',
    sale: 'بيع جديد', expense: 'مصروف جديد', payment: 'دفعة من زبون', delivery: 'تسليم بضاعة',
    newCust: 'زبون جديد', walkin: 'زبون عابر', total: 'المجموع', discount: 'حسم', paidAll: 'مدفوع كامل', paid: 'مدفوع', inAcc: 'بـ', credit: 'دين', onCredit: 'كلّو دين',
    later: '🚚 البضاعة بتتسلّم بعدين', from: 'من', note: 'ملاحظة', owesNow: 'عليه هلّق', owesAfter: 'بعد الدفعة', creditAfter: 'بيصير إلو عندنا',
    left: 'بعد التسليم بيبقى', nothingLeft: 'بعد التسليم ما بيبقى شي ناطر', stockShort: (p, a) => `⚠️ ${p}: باقي ${a} بس بالمخزن`, belowCost: p => `⚠️ ${p}: السعر أقل من الكلفة`,
    marketCost: 'دفعت بالسوق',
    saved: no => `✅ تسجّل${no ? ` — facture ${no}` : ''}`, cancelled: '❌ انلغى، ما تسجّل شي.', replaced: '✏️ تعدّلت، شوف البطاقة الجديدة تحت.', nothingWaiting: 'ما في شي ناطر تأكيد.', undone: no => `↩️ تراجعت${no ? ` — facture ${no} annulée` : ''}، ما عاد محسوب.`,
    already: 'هيدا تسجّل من قبل.', expired: 'خلص وقت هالتأكيد، ابعت الرسالة من جديد.', tooLate: 'ما بقى فيك تتراجع من هون، الغيه من التطبيق.', notYours: 'هيدا مش إلك.',
    noProduct: q => `ما في «${esc(q)}» بالمخزن. إذا منتج جديد، زيدو بالتطبيق (Stock) وبعدين ابعتلي البيعة من جديد.`, closeProduct: q => `ما في «${esc(q)}» بالظبط. هيدول الأقرب، كبوس على المنتج:`,
    which: (q, list) => `في أكتر من منتج بيشبه «${esc(q)}»، أيّا واحد؟\n${list}`,
    noPrice: p => `شو سعر ${esc(p)}؟ ما إلو سعر بالمخزن، قول السعر بالرسالة.`,
    needCost: p => `${esc(p)} طلبية خاصة: قول قدّيش دفعت بالسوق.`,
    needCustomer: 'لمين؟ البيع بالدين أو التسليم بعدين بدّو اسم الزبون.',
    noCustomer: q => `ما لقيت زبون «${esc(q)}». الدفعة لازم تكون من زبون مسجّل.`,
    whichCustomer: (q, list) => `في أكتر من زبون بيشبه «${esc(q)}»، أيّا واحد؟\n${list}`,
    badAmount: 'قدّيش المبلغ؟ ما فهمت الرقم.', noItems: 'شو بعت؟ ما فهمت المنتج.', badQty: p => `قدّيش العدد من ${esc(p)}؟`,
    nothingPending: who => `ما في بضاعة ناطرة تسليم${who ? ` لـ ${esc(who)}` : ''}.`,
    whichInvoice: list => `في أكتر من facture ناطرة تسليم، أيّا وحدة؟ قول رقم الـ facture:\n${list}`,
    notOnInvoice: p => `${esc(p)} مش ناطر تسليم على هيدي الـ facture.`,
    chooseProduct: q => `أيّا واحد قصدك${q ? ` بـ «${esc(q)}»` : ''}؟ كبوس على المنتج:`, chooseCustomer: q => `أيّا زبون قصدك${q ? ` بـ «${esc(q)}»` : ''}؟`, chooseInvoice: 'أيّا facture؟', newCustBtn: q => `➕ زبون جديد: ${q}`, tooMany: (p, a) => `${esc(p)}: باقي ${a} بس للتسليم.`
  },
  fr: {
    confirm: 'Confirmer ?', save: '✅ Enregistrer', cancel: '❌ Annuler', undo: '↩️ Annuler l’enregistrement',
    sale: 'Nouvelle vente', expense: 'Nouvelle dépense', payment: 'Paiement d’un client', delivery: 'Livraison',
    newCust: 'nouveau client', walkin: 'client de passage', total: 'Total', discount: 'Remise', paidAll: 'Payé en entier', paid: 'Payé', inAcc: 'en', credit: 'Crédit', onCredit: 'Tout à crédit',
    later: '🚚 Livraison plus tard', from: 'depuis', note: 'Note', owesNow: 'Doit maintenant', owesAfter: 'Après ce paiement', creditAfter: 'Avance du client',
    left: 'Reste à livrer après', nothingLeft: 'Plus rien à livrer après', stockShort: (p, a) => `⚠️ ${p} : seulement ${a} en stock`, belowCost: p => `⚠️ ${p} : prix sous le coût`,
    marketCost: 'payé au marché',
    saved: no => `✅ Enregistré${no ? ` — facture ${no}` : ''}`, cancelled: '❌ Annulé, rien n’a été enregistré.', replaced: '✏️ Modifiée, voir la nouvelle carte en dessous.', nothingWaiting: 'Rien n’attend de confirmation.', undone: no => `↩️ Annulé${no ? ` — facture ${no} annulée` : ''}, plus compté.`,
    already: 'Déjà enregistré.', expired: 'Cette confirmation a expiré, renvoyez le message.', tooLate: 'Trop tard pour annuler ici : annulez-le dans l’application.', notYours: 'Ce n’est pas à vous.',
    noProduct: q => `Pas de « ${esc(q)} » dans le stock. Si c’est un nouveau produit, ajoutez-le dans l’application (Stock), puis renvoyez-moi la vente.`, closeProduct: q => `Pas exactement « ${esc(q)} ». Les plus proches, touchez le produit :`,
    which: (q, list) => `Plusieurs produits ressemblent à « ${esc(q)} » ; lequel ?\n${list}`,
    noPrice: p => `Quel prix pour ${esc(p)} ? Il n’a pas de prix dans le stock : dites-le dans le message.`,
    needCost: p => `${esc(p)} est une commande spéciale : dites combien vous avez payé au marché.`,
    needCustomer: 'Pour qui ? Une vente à crédit ou livrée plus tard demande le nom du client.',
    noCustomer: q => `Je ne trouve pas le client « ${esc(q)} ». Un paiement doit venir d’un client enregistré.`,
    whichCustomer: (q, list) => `Plusieurs clients ressemblent à « ${esc(q)} » ; lequel ?\n${list}`,
    badAmount: 'Quel montant ? Je n’ai pas compris le chiffre.', noItems: 'Qu’avez-vous vendu ? Je n’ai pas compris le produit.', badQty: p => `Combien de ${esc(p)} ?`,
    nothingPending: who => `Rien en attente de livraison${who ? ` pour ${esc(who)}` : ''}.`,
    whichInvoice: list => `Plusieurs factures attendent une livraison ; laquelle ? Dites le numéro :\n${list}`,
    notOnInvoice: p => `${esc(p)} n’attend pas de livraison sur cette facture.`, tooMany: (p, a) => `${esc(p)} : seulement ${a} à livrer.`,
    chooseProduct: q => `Lequel${q ? ` pour « ${esc(q)} »` : ''} ? Touchez le produit :`, chooseCustomer: q => `Quel client${q ? ` pour « ${esc(q)} »` : ''} ?`, chooseInvoice: 'Quelle facture ?', newCustBtn: q => `➕ Nouveau client : ${q}`
  }
};
R.en = {...R.fr,
  confirm: 'Confirm?', save: '✅ Save', cancel: '❌ Cancel', undo: '↩️ Undo',
  sale: 'New sale', expense: 'New expense', payment: 'Customer payment', delivery: 'Delivery',
  newCust: 'new customer', walkin: 'walk-in', total: 'Total', discount: 'Discount', paidAll: 'Paid in full', paid: 'Paid', inAcc: 'into', credit: 'On credit', onCredit: 'All on credit',
  later: '🚚 Delivered later', from: 'from', note: 'Note', owesNow: 'Owes now', owesAfter: 'After this payment', creditAfter: 'Paid in advance',
  left: 'Left to deliver after', nothingLeft: 'Nothing left to deliver after', stockShort: (p, a) => `⚠️ ${p}: only ${a} in stock`, belowCost: p => `⚠️ ${p}: price below cost`, marketCost: 'paid at the market',
  saved: no => `✅ Saved${no ? ` — invoice ${no}` : ''}`, cancelled: '❌ Cancelled, nothing was saved.', replaced: '✏️ Changed, see the new card below.', nothingWaiting: 'Nothing is waiting for confirmation.', undone: no => `↩️ Undone${no ? ` — invoice ${no} voided` : ''}.`,
  already: 'Already saved.', expired: 'This confirmation expired; send the message again.', tooLate: 'Too late to undo here: void it in the app.', notYours: 'Not yours.',
  noProduct: q => `No “${esc(q)}” in stock. If it is a new product, add it in the app (Stock), then send me the sale again.`, closeProduct: q => `No exact “${esc(q)}”. The closest ones, tap the product:`,
  which: (q, list) => `Several products look like “${esc(q)}”; which one?\n${list}`,
  noPrice: p => `What price for ${esc(p)}? It has no price in stock; say it in the message.`, needCost: p => `${esc(p)} is a special order: say what you paid at the market.`,
  needCustomer: 'For whom? A credit sale or a later delivery needs the customer’s name.', noCustomer: q => `No customer “${esc(q)}”. A payment must come from a recorded customer.`,
  whichCustomer: (q, list) => `Several customers look like “${esc(q)}”; which one?\n${list}`,
  badAmount: 'What amount? I didn’t get the number.', noItems: 'What did you sell? I didn’t get the product.', badQty: p => `How many ${esc(p)}?`,
  nothingPending: who => `Nothing waiting for delivery${who ? ` for ${esc(who)}` : ''}.`, whichInvoice: list => `Several invoices wait for delivery; which one? Say the number:\n${list}`,
  notOnInvoice: p => `${esc(p)} is not waiting on this invoice.`, tooMany: (p, a) => `${esc(p)}: only ${a} left to deliver.`,
  chooseProduct: q => `Which one${q ? ` for “${esc(q)}”` : ''}? Tap the product:`, chooseCustomer: q => `Which customer${q ? ` for “${esc(q)}”` : ''}?`, chooseInvoice: 'Which invoice?', newCustBtn: q => `➕ New customer: ${q}`
};
export const rwords = lang => R[lang] || R.ar;

/* ----- finding things: see match.js ----- */
const gnfAccounts = S => Object.entries(S.accounts).filter(([, a]) => a.active !== false && (a.currency || 'GNF') !== 'USD');
function pickAccount(S, id){
  const list = gnfAccounts(S);
  if (!list.length) return '';
  if (id && list.some(([k]) => k === id)) return id;
  return (list.find(([k]) => k === 'cash') || list[0])[0];
}
const accName = (S, id) => accFr((S.accounts[id] || {}).name || '—');
const validDate = (d, today) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d <= today ? d : today;
const custLine = (S, c) => c.id ? esc(S.customers[c.id].name) : c.newName ? `${esc(c.newName)}` : '';

/* ----- drafts: {ok:false, text} when something is missing, or {ok:true, kind, plan, text} ----- */
/* A draft can also stop on a question with buttons: {ok:false, ask:{kind, query, title, options:[{label, set}]}}.
   Tapping a button applies `set` to the AI's answer (see applyChoice) and the draft is made again. */
const custLabel = c => `${c.name}${c.phone ? ` · ${c.phone}` : ''}`;
export function makeDraft(fn, args, ctx){
  const {S, D, today} = ctx, lang = ['ar', 'fr', 'en'].includes(args.lang) ? args.lang : 'ar', w = rwords(lang), wd = words(lang);
  const aliases = ctx.aliases || {}, fail = text => ({ok: false, text});
  const ask = (kind, query, title, options) => ({ok: false, lang, ask: {kind, query: String(query || ''), title, options}});
  const custChoice = (name, ids, extra = []) => ask('customer', name, w.chooseCustomer(name), [...ids.map(k => ({label: custLabel(S.customers[k]), set: {customer_id: k}})), ...extra]);
  const date = validDate(args.date, today), dateLine = date !== today ? `📅 ${dayLabel(date, wd)}` : '';

  if (fn === 'record_expense'){
    const amount = n(args.amount); if (!(amount > 0)) return fail(w.badAmount);
    const category = EXP_CATS.includes(args.category) ? args.category : 'Other', accountId = pickAccount(S, args.account_id);
    const plan = {category, amount: Math.round(amount), accountId, date, note: String(args.note || '').slice(0, 200)};
    const text = [`💸 <b>${w.expense}</b> — ${w.confirm}`, `${esc(catFr(category))}: <b>${gnf(plan.amount)} GNF</b>`, accountId ? `${w.from} ${esc(accName(S, accountId))}` : '', plan.note ? `${w.note}: ${esc(plan.note)}` : '', dateLine].filter(Boolean).join('\n');
    return {ok: true, kind: 'expense', lang, plan, text};
  }

  if (fn === 'record_payment'){
    const amount = n(args.amount); if (!(amount > 0)) return fail(w.badAmount);
    const fc = findCustomer(S, {id: args.customer_id, name: args.customer_name}, aliases.customers);
    if (fc.options) return custChoice(args.customer_name, fc.options);
    if (!fc.id) return fail(w.noCustomer(args.customer_name || ''));
    const customerId = fc.id, accountId = pickAccount(S, args.account_id), bal = D.custBal[customerId] || 0, after = bal - amount;
    const plan = {customerId, amount: Math.round(amount), accountId, date, note: String(args.note || '').slice(0, 200)};
    const text = [`💵 <b>${w.payment}</b> — ${w.confirm}`, `👤 ${esc(S.customers[customerId].name)}`, `<b>${gnf(plan.amount)} GNF</b>${accountId ? ` ${w.inAcc} ${esc(accName(S, accountId))}` : ''}`,
      `${w.owesNow}: ${gnf(bal)} → ${after >= 0 ? `${w.owesAfter}: <b>${gnf(after)}</b>` : `${w.creditAfter}: <b>${gnf(-after)}</b>`}`, plan.note ? `${w.note}: ${esc(plan.note)}` : '', dateLine].filter(Boolean).join('\n');
    return {ok: true, kind: 'payment', lang, plan, text};
  }

  if (fn === 'record_sale'){
    const raw = Array.isArray(args.items) ? args.items : [];
    if (!raw.length) return fail(w.noItems);
    const items = [], warns = [];
    for (const [idx, it] of raw.entries()){
      const fp = findProduct(S, {id: it.product_id, candidates: it.candidate_ids, query: it.product_query}, aliases.products);
      if (fp.options) return ask('product', it.product_query, (fp.partial ? w.closeProduct : w.chooseProduct)(it.product_query), fp.options.map(k => ({label: prodName(S.products[k]), set: {item: idx, product_id: k}})));
      if (!fp.id) return fail(w.noProduct(it.product_query || it.product_id || ''));
      const pid = fp.id, p = S.products[pid], x = D.prod[pid] || {avail: 0, avg: 0};
      const q = n(it.qty); if (!(q > 0)) return fail(w.badQty(prodName(p)));
      let price = n(it.unit_price);
      if (!(price > 0) && n(it.line_total) > 0) price = n(it.line_total) / q;
      if (!(price > 0)) price = +p.price || 0;
      if (!(price > 0)) return fail(w.noPrice(prodName(p)));
      const line = {productId: pid, name: p.name, brand: p.brand || '', sku: p.sku || '', qty: r3(q), price: Math.round(price)};
      if (p.special){
        const cost = n(it.cost_paid); if (!(cost > 0)) return fail(w.needCost(prodName(p)));
        line.special = true; line.cost = Math.round(cost); line.costAcc = pickAccount(S, it.cost_account_id);
      } else {
        if (q > (x.avail ?? x.stock ?? 0) + 1e-9) warns.push(w.stockShort(esc(prodName(p)), qty(Math.max(0, x.avail ?? 0))));
        if (x.avg > 0 && price < x.avg) warns.push(w.belowCost(esc(prodName(p))));
      }
      items.push(line);
    }
    const subtotal = sum(items, i => i.qty * i.price);
    const discount = Math.max(0, Math.min(Math.round(n(args.discount) || 0), subtotal)), total = subtotal - discount;
    let paid = args.paid_in_full === false || (args.paid_amount != null && args.paid_amount !== '' && !args.paid_in_full) ? Math.max(0, Math.round(n(args.paid_amount) || 0)) : total;
    paid = Math.min(paid, total);
    const deliverLater = !!args.deliver_later;
    // the buyer: a known customer, a new one (needed for credit or a later delivery), or a walk-in name
    let customer = {};
    const name = String(args.customer_name || '').trim();
    const fc = args.customer_new ? {} : findCustomer(S, {id: args.customer_id, name}, aliases.customers);
    if (fc.options) return custChoice(name, fc.options, name ? [{label: w.newCustBtn(name), set: {customer_new: true}}] : []);
    if (fc.id) customer = {id: fc.id};
    else if (name && (paid < total || deliverLater)) customer = {newName: name.slice(0, 80)};
    else if (name) customer = {walkin: name.slice(0, 80)};
    if ((paid < total || deliverLater) && !customer.id && !customer.newName) return fail(w.needCustomer);
    const accountId = pickAccount(S, args.account_id);
    const plan = {customer, items, discount, paid, accountId, deliverLater, date, note: String(args.note || '').slice(0, 200)};
    const who = customer.id ? `👤 ${esc(S.customers[customer.id].name)}` : customer.newName ? `👤 ${esc(customer.newName)} (${w.newCust})` : customer.walkin ? `👤 ${esc(customer.walkin)} (${w.walkin})` : '';
    const payLine = paid >= total ? `${w.paidAll}${accountId ? ` ${w.inAcc} ${esc(accName(S, accountId))}` : ''}` : paid > 0 ? `${w.paid}: ${gnf(paid)}${accountId ? ` ${w.inAcc} ${esc(accName(S, accountId))}` : ''} · ${w.credit}: <b>${gnf(total - paid)}</b>` : `${w.onCredit}: <b>${gnf(total)}</b>`;
    const text = [`🧾 <b>${w.sale}</b> — ${w.confirm}`, who,
      ...items.map(i => `• ${esc(prodName(i))} × ${qty(i.qty)} × ${gnf(i.price)} = ${gnf(i.qty * i.price)}${i.special ? ` (${w.marketCost} ${gnf(i.qty * i.cost)} ${w.from} ${esc(accName(S, i.costAcc))})` : ''}`),
      discount ? `${w.discount}: −${gnf(discount)}` : '', `${w.total}: <b>${gnf(total)} GNF</b>`, payLine, deliverLater ? w.later : '', plan.note ? `${w.note}: ${esc(plan.note)}` : '', dateLine, ...warns].filter(Boolean).join('\n');
    return {ok: true, kind: 'sale', lang, plan, text};
  }

  if (fn === 'record_delivery'){
    const fc = findCustomer(S, {id: args.customer_id, name: args.customer_name}, aliases.customers);
    const custIds = fc.id ? [fc.id] : fc.options || [];
    let waiting = D.sales.filter(s => !s.void && s.pending > 0);
    const invQ = String(args.invoice_no || '').trim().toUpperCase();
    if (invQ){ const no = +invQ.replace(/^[A-Z]-?0*/, '') || +invQ; waiting = waiting.filter(s => invNoS(s) === invQ || +s.no === no); }
    if (custIds.length) waiting = waiting.filter(s => custIds.includes(s.customerId));
    else if (args.customer_name && !invQ) { const q = norm(args.customer_name); waiting = waiting.filter(s => norm(s.walkin).includes(q)); }
    if (!waiting.length) return fail(w.nothingPending(args.customer_name || ''));
    if (waiting.length > 1) return ask('invoice', '', w.chooseInvoice, waiting.slice(0, 6).map(s => ({label: `${invNoS(s)} · ${ctx.core.custName(s)} · ${dayLabel(s.date, wd)}`, set: {invoice_no: invNoS(s)}})));
    const s = waiting[0], items = {};
    if (args.everything || !Array.isArray(args.items) || !args.items.length) s.items.forEach((i, k) => { if (i.pending > 0) items[k] = i.pending; });
    else for (const it of args.items){
      const fp = findProduct(S, {id: it.product_id, candidates: it.candidate_ids, query: it.product_query}, aliases.products);
      const want = n(it.qty), pids = fp.id ? [fp.id] : fp.options || [];
      const k = s.items.findIndex((i, kk) => i.pending > 0 && (pids.includes(i.productId) || (!pids.length && norm(i.name).includes(norm(it.product_query)))) && !(kk in items));
      if (k < 0) return fail(w.notOnInvoice(it.product_query || ''));
      if (!(want > 0)) return fail(w.badQty(s.items[k].name));
      if (want > s.items[k].pending + 1e-9) return fail(w.tooMany(s.items[k].name, qty(s.items[k].pending)));
      items[k] = r3(want);
    }
    const left = s.items.map((i, k) => ({i, left: r3(i.pending - (items[k] || 0))})).filter(x => x.left > 0);
    const plan = {saleId: s.id, items, date: date < s.date ? s.date : date, note: String(args.note || '').slice(0, 200)};
    const text = [`🚚 <b>${w.delivery}</b> — ${w.confirm}`, `👤 ${esc(ctx.core.custName(s))} · ${invNoS(s)}`,
      ...Object.entries(items).map(([k, q]) => `• ${esc(prodName(s.items[k]))} × ${qty(q)}`),
      left.length ? `${w.left}: ${esc(left.map(x => `${x.i.name} × ${qty(x.left)}`).join(', '))}` : w.nothingLeft, plan.note ? `${w.note}: ${esc(plan.note)}` : '', dateLine].filter(Boolean).join('\n');
    return {ok: true, kind: 'delivery', lang, plan, text};
  }
  return null;
}

/* ----- saving: the writes for a confirmed draft, built from fresh data ----- */
// The bot's invoices get their own letter so their numbers never clash with the shop's phones.
export function botSeries(S, cols){
  const bot = ((cols && cols.config) || {}).bot || {};
  if (bot.series) return {series: bot.series, isNew: false};
  const used = new Set(['A', 'B', 'C', ...Object.values(S.members || {}).map(m => String(m.code || '').toUpperCase())]);
  const series = ['V', 'T', 'W', 'X', 'Y', 'Z'].find(l => !used.has(l)) || 'V';
  return {series, isNew: true};
}

export function buildWrites(kind, plan, ctx, by){
  const {S, D, cols, today} = ctx, at = new Date().toISOString(), writes = [], undo = [];
  const pay = accountId => accountId ? {accountId, method: (S.accounts[accountId] || {}).name || ''} : {method: 'Cash'};
  if (kind === 'expense'){
    const id = uid();
    writes.push({col: 'expenses', id, data: {date: plan.date || today, category: plan.category, amount: plan.amount, ...pay(plan.accountId), note: plan.note || '', by, at, via: 'telegram'}});
    undo.push({col: 'expenses', id});
    return {writes, undo, label: ''};
  }
  if (kind === 'payment'){
    if (!S.customers[plan.customerId]) throw new Error('customer gone');
    const id = uid();
    writes.push({col: 'payments', id, data: {date: plan.date || today, customerId: plan.customerId, amount: plan.amount, ...pay(plan.accountId), note: plan.note || '', by, at, via: 'telegram'}});
    undo.push({col: 'payments', id});
    return {writes, undo, label: ''};
  }
  if (kind === 'sale'){
    let customerId = plan.customer.id || null;
    if (customerId && !S.customers[customerId]) throw new Error('customer gone');
    if (!customerId && plan.customer.newName){
      customerId = uid();
      writes.push({col: 'customers', id: customerId, data: {name: plan.customer.newName, phone: '', address: '', note: 'Added by voice (Telegram)', editedAt: at, createdAt: at}});
    }
    const {series, isNew} = botSeries(S, cols);
    if (isNew) writes.push({col: 'config', id: 'bot', data: {series}, paths: [['series']]});
    const no = Math.max((D.maxNoBy[series] || 0) + 1, parseInt(S.settings.invoiceStart, 10) || 1);
    const items = plan.items.map(i => {
      if (!S.products[i.productId]) throw new Error('product gone');
      return i.special ? {...i} : {...i, cost: Math.round(((D.prod[i.productId] || {}).avg || 0) * 100) / 100};
    });
    const total = sum(items, i => i.qty * i.price) - (plan.discount || 0);
    const id = uid();
    writes.push({col: 'sales', id, data: {no, series, date: plan.date || today, customerId, walkin: customerId ? '' : (plan.customer.walkin || ''), items, discount: plan.discount || 0,
      paid: Math.min(plan.paid, total), ...pay(plan.accountId), note: plan.note || '', by, at, via: 'telegram', ...(plan.deliverLater ? {deliverLater: true} : {})}});
    undo.push({col: 'sales', id});
    return {writes, undo, label: invNo(no, series)};
  }
  if (kind === 'delivery'){
    const s = D.sales.find(x => x.id === plan.saleId);
    if (!s || s.void) throw new Error('sale gone');
    for (const [k, q] of Object.entries(plan.items)) if (!(s.items[k] && s.items[k].pending + 1e-9 >= q)) throw new Error('already delivered');
    const did = uid();
    writes.push({col: 'sales', id: s.id, data: {deliveries: {[did]: {date: plan.date || today, items: plan.items, note: plan.note || '', by, at}}}, paths: [['deliveries', did]]});
    undo.push({col: 'sales', id: s.id, delivery: did});
    return {writes, undo, label: invNoS(s)};
  }
  throw new Error('unknown record');
}

// Undo = void, the way the app voids (nothing is deleted).
export function undoWrites(undo, by){
  const at = new Date().toISOString();
  return undo.map(u => u.delivery
    ? {col: u.col, id: u.id, data: {deliveries: {[u.delivery]: {void: true, voidAt: at, voidBy: by}}}, paths: [['deliveries', u.delivery, 'void'], ['deliveries', u.delivery, 'voidAt'], ['deliveries', u.delivery, 'voidBy']]}
    : {col: u.col, id: u.id, data: {void: true, voidAt: at, voidBy: by}, paths: [['void'], ['voidAt'], ['voidBy']]});
}

// Apply a tapped choice to the AI's answer, so the draft can be made again.
export function applyChoice(args, set){
  const a = JSON.parse(JSON.stringify(args || {}));
  if (set.item != null && Array.isArray(a.items) && a.items[set.item]){ a.items[set.item].product_id = set.product_id; delete a.items[set.item].candidate_ids; }
  if (set.customer_id){ a.customer_id = set.customer_id; delete a.customer_new; }
  if (set.customer_new) a.customer_new = true;
  if (set.invoice_no) a.invoice_no = set.invoice_no;
  return a;
}
