// Recording by voice: the AI's understanding becomes a draft that is checked like the app checks it, shown to the
// owner as a card, and saved only when he taps ✅. Records are written exactly the way the app writes them.
import { sum, r3, money, qtyFmt, fmtAcc, todayStr, invNo, invNoS, EXP_CATS } from '../core.js';
import { esc, dayLabel, words, catFr, accFr } from './answers.js';
import { findProduct, findCustomer, findSupplier } from './match.js';
import { removeFileWrites } from './documents.js';

const gnf = n => money(n).replace(/,/g, ' ');
const qty = n => qtyFmt(n).replace(/,/g, ' ');
const fa = (v, cur) => fmtAcc(v, cur).replace(/,/g, ' ');
const r2 = v => Math.round(v * 100) / 100;
const curAmt = (v, cur) => cur === 'USD' ? fa(v, 'USD') : `${qtyFmt(v).replace(/,/g, ' ')} ${cur}`;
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
    purchase: 'شراء بضاعة', supPayment: 'دفعة لمورّد', transfer: 'تحويل بين الحسابات', receive: 'وصلت البضاعة', rateT: 'سعر الدولار',
    newSup: 'مورّد جديد', noSup: 'بلا مورّد', inTransit: '🚢 بالطريق: ما بتنحسب بالمخزن لحتى توصل', arrivedNow: '📦 بتنزل عالمخزن', importT: 'Import',
    rateLine: (cur, r, auto) => `سعر الصرف: 1 ${cur} = ${gnf(r)} GNF${auto ? ' (سعر اليوم)' : ''}`, needRate: cur => `قدّيش سعر الـ ${cur}؟ قول كم GNF بالـ 1 ${cur}.`,
    goods: 'البضاعة', extrasT: 'مصاريف', notPaid: 'مش مدفوع', landed: 'الكلفة الواصلة', unitVsPrice: (p, c, pr) => `⚠️ ${p}: الكلفة ${c} أعلى من سعر البيع ${pr}`,
    paidSup: 'دفعنا', weOweAfter: 'بيبقى علينا للمورّد', allCreditSup: 'كلّو دين علينا', tooMuchPaid: max => `المبلغ المدفوع أكتر من حق البضاعة (${max} GNF).`,
    noCostPrice: p => `بقدّيش اشتريت ${esc(p)}؟ قول السعر.`, noItemsBuy: 'شو اشتريت؟ ما فهمت المنتج.',
    noProductBuy: q => `ما في «${esc(q)}» بالمخزن. إذا منتج جديد، زيدو بالتطبيق (Stock) وبعدين ابعتلي الشراء من جديد.`,
    chooseSupplier: q => `أيّا مورّد قصدك${q ? ` بـ «${esc(q)}»` : ''}؟`, newSupBtn: q => `➕ مورّد جديد: ${q}`, noSupplier: q => `ما لقيت مورّد «${esc(q)}».`,
    weOweNow: 'علينا هلّق', oweNothing: q => `ما علينا شي لـ ${esc(q)}.`, tooMuchSup: (q, m) => `علينا لـ ${esc(q)} ${m} GNF بس.`, appliedTo: 'على', oldDebt: 'دين قديم',
    whichFrom: 'من أيّا حساب طلعت المصاري؟', whichTo: 'لأيّا حساب فاتت المصاري؟', sameAcc: 'لازم يكونوا حسابين مختلفين.', receives: 'بيوصل', fee: 'عمولة', balAfter: 'بيصير فيه', negWarn: a => `⚠️ ${esc(a)} بيصير بالناقص`,
    nothingTransit: 'ما في بضاعة بالطريق.', chooseTransit: 'أيّا شحنة وصلت؟', rateWas: 'كان',
    newProduct: 'منتج جديد', changeProduct: 'تعديل منتج', stockFix: 'تصحيح المخزن', newProdBtn: q => `➕ منتج جديد: ${q}`,
    exists: p => `«${esc(p)}» موجود من قبل.`, existsHidden: p => `«${esc(p)}» موجود بس مخبّى. ظهّرو من التطبيق.`,
    catL: 'الفئة', unitL: 'بينباع بالـ', priceL: 'سعر البيع', costL: 'الكلفة', minL: 'نبّهني لما يوصل لـ', openL: 'موجود هلّق', noSalePrice: 'سعر البيع مش محدّد، قلّي ياه قبل ✅ أو حطّو بعدين.',
    specialL: 'طلبية خاصة: ما في مخزن', newLine: (p, pr) => `🆕 بينزاد منتج جديد: ${p}${pr ? ` · سعر البيع ${pr}` : ''}`, nothingToChange: 'شو بدّك تغيّر بالمنتج؟ ما فهمت.',
    belowAvg: a => `⚠️ السعر أقل من الكلفة (${a})`, stockNow: 'بالمخزن هلّق', stockAfter: 'بيصير', countSame: p => `العدد مزبوط: ${esc(p)} ما بدّو تغيير.`, needCount: 'قدّيش العدد؟', needName: 'شو اسم المنتج؟',
    noProductOther: q => `ما في «${esc(q)}» بالمخزن.`, specialNoStock: p => `${esc(p)} طلبية خاصة، ما إلو مخزن.`,
    costFix: 'تصحيح الكلفة', costFrom: 'الكلفة جاية من', avgL: 'متوسط الكلفة', salesFixed: 'مبيعات بتتصحّح كلفتها', profitChange: 'الربح بيتغيّر', noSalesFix: 'ما في مبيعات بالكلفة الغلط.',
    whichEntry: 'أيّا إدخال كانت كلفتو غلط؟', costInPurchase: p => `الكلفة جاية من شراء (${esc(p)}). صحّح السعر بالشراء من التطبيق.`,
    saved: no => `✅ تسجّل${no ? ` — facture ${no}` : ''}`, cancelled: '❌ انلغى، ما تسجّل شي.', replaced: '✏️ تعدّلت، شوف البطاقة الجديدة تحت.', nothingWaiting: 'ما في شي ناطر تأكيد.', undone: no => `↩️ تراجعت${no ? ` — facture ${no} annulée` : ''}، ما عاد محسوب.`,
    already: 'هيدا تسجّل من قبل.', expired: 'خلص وقت هالتأكيد، ابعت الرسالة من جديد.', tooLate: 'ما بقى فيك تتراجع من هون، الغيه من التطبيق.', notYours: 'هيدا مش إلك.',
    noProduct: q => `ما في «${esc(q)}» بالمخزن. إذا منتج جديد، قلّي «زيد منتج جديد ${esc(q)} بسعر …» أو سجّل شراؤو، وبعدين ابعتلي البيعة.`, closeProduct: q => `ما في «${esc(q)}» بالظبط. هيدول الأقرب، كبوس على المنتج:`,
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
    purchase: 'Achat de marchandise', supPayment: 'Paiement fournisseur', transfer: 'Transfert entre comptes', receive: 'Marchandise arrivée', rateT: 'Taux du dollar',
    newSup: 'nouveau fournisseur', noSup: 'sans fournisseur', inTransit: '🚢 En transit : pas compté dans le stock avant l’arrivée', arrivedNow: '📦 Entre dans le stock', importT: 'Import',
    rateLine: (cur, r, auto) => `Taux : 1 ${cur} = ${gnf(r)} GNF${auto ? ' (taux du jour)' : ''}`, needRate: cur => `Quel taux ? Combien de GNF pour 1 ${cur} ?`,
    goods: 'Marchandise', extrasT: 'Frais', notPaid: 'non payé', landed: 'Coût de revient', unitVsPrice: (p, c, pr) => `⚠️ ${p} : coût ${c} au-dessus du prix de vente ${pr}`,
    paidSup: 'Payé', weOweAfter: 'Reste dû au fournisseur', allCreditSup: 'Tout à crédit', tooMuchPaid: max => `Le montant payé dépasse la marchandise (${max} GNF).`,
    noCostPrice: p => `À quel prix avez-vous acheté ${esc(p)} ? Dites-le.`, noItemsBuy: 'Qu’avez-vous acheté ? Je n’ai pas compris le produit.',
    noProductBuy: q => `Pas de « ${esc(q)} » dans le stock. Si c’est un nouveau produit, ajoutez-le dans l’application (Stock), puis renvoyez-moi l’achat.`,
    chooseSupplier: q => `Quel fournisseur${q ? ` pour « ${esc(q)} »` : ''} ?`, newSupBtn: q => `➕ Nouveau fournisseur : ${q}`, noSupplier: q => `Je ne trouve pas le fournisseur « ${esc(q)} ».`,
    weOweNow: 'Dû maintenant', oweNothing: q => `Nous ne devons rien à ${esc(q)}.`, tooMuchSup: (q, m) => `Nous ne devons que ${m} GNF à ${esc(q)}.`, appliedTo: 'Pour', oldDebt: 'Ancienne dette',
    whichFrom: 'De quel compte part l’argent ?', whichTo: 'Vers quel compte ?', sameAcc: 'Il faut deux comptes différents.', receives: 'reçoit', fee: 'Frais', balAfter: 'Solde après', negWarn: a => `⚠️ ${esc(a)} passe en négatif`,
    nothingTransit: 'Aucune marchandise en transit.', chooseTransit: 'Quel envoi est arrivé ?', rateWas: 'avant',
    newProduct: 'Nouveau produit', changeProduct: 'Modifier un produit', stockFix: 'Correction de stock', newProdBtn: q => `➕ Nouveau produit : ${q}`,
    exists: p => `« ${esc(p)} » existe déjà.`, existsHidden: p => `« ${esc(p)} » existe déjà mais il est masqué : réaffichez-le dans l’application.`,
    catL: 'Catégorie', unitL: 'Vendu à la', priceL: 'Prix de vente', costL: 'Coût', minL: 'Alerte quand il reste', openL: 'En stock maintenant', noSalePrice: 'Prix de vente non fixé : dites-le avant ✅ ou mettez-le plus tard.',
    specialL: 'Commande spéciale : pas de stock', newLine: (p, pr) => `🆕 Nouveau produit ajouté : ${p}${pr ? ` · prix de vente ${pr}` : ''}`, nothingToChange: 'Que faut-il changer sur ce produit ? Je n’ai pas compris.',
    belowAvg: a => `⚠️ Prix sous le coût (${a})`, stockNow: 'En stock maintenant', stockAfter: 'devient', countSame: p => `Le compte est juste : rien à changer pour ${esc(p)}.`, needCount: 'Combien ?', needName: 'Quel est le nom du produit ?',
    noProductOther: q => `Pas de « ${esc(q)} » dans le stock.`, specialNoStock: p => `${esc(p)} est une commande spéciale, sans stock.`,
    costFix: 'Correction du coût', costFrom: 'Le coût vient de', avgL: 'Coût moyen', salesFixed: 'Ventes corrigées', profitChange: 'Le bénéfice change de', noSalesFix: 'Aucune vente faite avec l’ancien coût.',
    whichEntry: 'Quelle entrée avait le mauvais coût ?', costInPurchase: p => `Le coût vient d’un achat (${esc(p)}). Corrigez le prix dans l’achat, dans l’application.`,
    saved: no => `✅ Enregistré${no ? ` — facture ${no}` : ''}`, cancelled: '❌ Annulé, rien n’a été enregistré.', replaced: '✏️ Modifiée, voir la nouvelle carte en dessous.', nothingWaiting: 'Rien n’attend de confirmation.', undone: no => `↩️ Annulé${no ? ` — facture ${no} annulée` : ''}, plus compté.`,
    already: 'Déjà enregistré.', expired: 'Cette confirmation a expiré, renvoyez le message.', tooLate: 'Trop tard pour annuler ici : annulez-le dans l’application.', notYours: 'Ce n’est pas à vous.',
    noProduct: q => `Pas de « ${esc(q)} » dans le stock. Si c’est un nouveau produit, dites « nouveau produit ${esc(q)} à … » ou enregistrez son achat, puis renvoyez-moi la vente.`, closeProduct: q => `Pas exactement « ${esc(q)} ». Les plus proches, touchez le produit :`,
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
  purchase: 'Goods bought', supPayment: 'Supplier payment', transfer: 'Transfer between accounts', receive: 'Goods arrived', rateT: 'Dollar rate',
  newSup: 'new supplier', noSup: 'no supplier', inTransit: '🚢 In transit: not counted in stock until it arrives', arrivedNow: '📦 Goes into stock',
  rateLine: (cur, r, auto) => `Rate: 1 ${cur} = ${gnf(r)} GNF${auto ? ' (today’s rate)' : ''}`, needRate: cur => `What rate? How many GNF for 1 ${cur}?`,
  goods: 'Goods', extrasT: 'Costs', notPaid: 'not paid', landed: 'Landed cost', unitVsPrice: (p, c, pr) => `⚠️ ${p}: cost ${c} above the sale price ${pr}`,
  paidSup: 'Paid', weOweAfter: 'Still owed to the supplier', allCreditSup: 'All on credit', tooMuchPaid: max => `The amount paid is more than the goods (${max} GNF).`,
  noCostPrice: p => `What did you pay for ${esc(p)}? Say the price.`, noItemsBuy: 'What did you buy? I didn’t get the product.',
  noProductBuy: q => `No “${esc(q)}” in stock. If it is a new product, add it in the app (Stock), then send me the purchase again.`,
  chooseSupplier: q => `Which supplier${q ? ` for “${esc(q)}”` : ''}?`, newSupBtn: q => `➕ New supplier: ${q}`, noSupplier: q => `No supplier “${esc(q)}”.`,
  weOweNow: 'Owed now', oweNothing: q => `We owe nothing to ${esc(q)}.`, tooMuchSup: (q, m) => `We only owe ${m} GNF to ${esc(q)}.`, appliedTo: 'For', oldDebt: 'Old debt',
  whichFrom: 'Which account did the money leave?', whichTo: 'Into which account?', sameAcc: 'Pick two different accounts.', receives: 'receives', fee: 'Fee', balAfter: 'Balance after', negWarn: a => `⚠️ ${esc(a)} goes below zero`,
  nothingTransit: 'No goods in transit.', chooseTransit: 'Which shipment arrived?', rateWas: 'was',
  newProduct: 'New product', changeProduct: 'Change a product', stockFix: 'Stock correction', newProdBtn: q => `➕ New product: ${q}`,
  exists: p => `“${esc(p)}” already exists.`, existsHidden: p => `“${esc(p)}” already exists but is hidden: show it again in the app.`,
  catL: 'Category', unitL: 'Sold by the', priceL: 'Sale price', costL: 'Cost', minL: 'Alert when stock reaches', openL: 'In stock now', noSalePrice: 'No sale price yet: say it before ✅ or set it later.',
  specialL: 'Special order: no stock kept', newLine: (p, pr) => `🆕 New product added: ${p}${pr ? ` · sale price ${pr}` : ''}`, nothingToChange: 'What should change on this product? I didn’t get it.',
  belowAvg: a => `⚠️ Price below cost (${a})`, stockNow: 'In stock now', stockAfter: 'becomes', countSame: p => `The count matches: nothing to change for ${esc(p)}.`, needCount: 'How many?', needName: 'What is the product called?',
  noProductOther: q => `No “${esc(q)}” in stock.`, specialNoStock: p => `${esc(p)} is a special order, with no stock.`,
  costFix: 'Cost correction', costFrom: 'Cost comes from', avgL: 'Average cost', salesFixed: 'Sales corrected', profitChange: 'Profit changes by', noSalesFix: 'No sale used the old cost.',
  whichEntry: 'Which entry had the wrong cost?', costInPurchase: p => `The cost comes from a purchase (${esc(p)}). Correct its price in the purchase, in the app.`,
  saved: no => `✅ Saved${no ? ` — invoice ${no}` : ''}`, cancelled: '❌ Cancelled, nothing was saved.', replaced: '✏️ Changed, see the new card below.', nothingWaiting: 'Nothing is waiting for confirmation.', undone: no => `↩️ Undone${no ? ` — invoice ${no} voided` : ''}.`,
  already: 'Already saved.', expired: 'This confirmation expired; send the message again.', tooLate: 'Too late to undo here: void it in the app.', notYours: 'Not yours.',
  noProduct: q => `No “${esc(q)}” in stock. If it is new, say “new product ${esc(q)} at …” or record its purchase, then send me the sale again.`, closeProduct: q => `No exact “${esc(q)}”. The closest ones, tap the product:`,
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
const accCur = (S, id) => (S.accounts[id] || {}).currency || 'GNF';
const activeAccounts = S => Object.entries(S.accounts).filter(([, a]) => a.active !== false).sort((a, b) => ((a[1].order ?? 99) - (b[1].order ?? 99)) || String(a[1].name).localeCompare(String(b[1].name)));
// any active account, dollars included (supplier payments and transfers); Cash box when he named none
function pickAnyAccount(S, id){
  if (id && S.accounts[id] && S.accounts[id].active !== false) return id;
  return pickAccount(S, '');
}
const todayRate = D => (D.rate && +D.rate.rate) || 0;
const UNIT_FR = {piece: 'pièce', box: 'boîte', carton: 'carton', set: 'set', pair: 'paire', meter: 'mètre', roll: 'rouleau', bar: 'barre', kg: 'kg', liter: 'litre', lot: 'lot'};
const UNITS = Object.keys(UNIT_FR);
const REASON = {
  ar: {'Opening stock': 'مخزون أوّلي', 'Stock count correction': 'تصحيح بعد العدّ', 'Damaged or lost': 'تالف أو ضايع', 'Own use': 'استعمال خاص', 'Other increase': 'زيادة', 'Other decrease': 'نقصان'},
  fr: {'Opening stock': 'Stock d’ouverture', 'Stock count correction': 'Correction après comptage', 'Damaged or lost': 'Abîmé ou perdu', 'Own use': 'Usage propre', 'Other increase': 'Autre entrée', 'Other decrease': 'Autre sortie'}
};
const DECREASE = ['Damaged or lost', 'Own use', 'Other decrease'];
const ADJ_REASONS_OK = r => r in REASON.fr;
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
// the app allows the same name and model under different brands: only name + brand + model together are unique
const findDup = (S, name, brand, sku, except) => Object.entries(S.allProducts || S.products).find(([k, p]) => k !== except && same(p.name, name) && same(p.brand, brand) && same(p.sku, sku));
const cap = t => { t = String(t || '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : t; };
// a product he names that is not in the list: name, brand and model from the AI, or split from his words
function newProductFrom(S, it){
  let name = String(it.new_name || '').trim(), brand = String(it.new_brand || '').trim(), sku = String(it.new_model || '').trim();
  if (!name){
    const brands = new Map([...['Samsung', 'LG', 'Sharp', 'Hisense', 'Haier', 'Nasco', 'TCL', 'Midea', 'Grohe', 'Roca', 'Beko', 'Westpool'], ...Object.values(S.products).map(p => p.brand).filter(Boolean)].map(b => [b.toLowerCase(), b]));
    const rest = [];
    for (const w of String(it.product_query || '').trim().split(/\s+/).filter(Boolean)){
      if (!brand && brands.has(w.toLowerCase())) brand = brands.get(w.toLowerCase());
      else if (!sku && /\d/.test(w) && /[a-z]/i.test(w) && !/^\d+(mm|cm|m|l|w|kg|v)$/i.test(w)) sku = w.toUpperCase();
      else rest.push(w);
    }
    name = cap(rest.join(' '));
  }
  return {name: cap(name).slice(0, 80), brand: brand.slice(0, 40), sku: sku.slice(0, 40), category: String(it.new_category || '').trim().slice(0, 40), price: Math.max(0, Math.round(n(it.sale_price) || 0))};
}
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

  if (fn === 'record_purchase'){
    const raw = Array.isArray(args.items) ? args.items : [];
    if (!raw.length) return fail(w.noItemsBuy);
    // the supplier: known, new (named but not found), or none
    const sname = String(args.supplier_name || '').trim().slice(0, 80);
    let supplier = {};
    if (args.supplier_new && sname) supplier = {newName: sname};
    else if (args.supplier_id || sname){
      const fs = findSupplier(S, {id: args.supplier_id, name: sname}, aliases.suppliers);
      if (fs.options) return ask('supplier', sname, w.chooseSupplier(sname), [...fs.options.map(k => ({label: S.suppliers[k].name, set: {supplier_id: k}})), ...(sname ? [{label: w.newSupBtn(sname), set: {supplier_new: true}}] : [])]);
      supplier = fs.id ? {id: fs.id} : sname ? {newName: sname} : {};
    }
    const currency = ['GNF', 'USD', 'EUR', 'CNY', 'AED'].includes(args.currency) ? args.currency : 'GNF', fx = currency !== 'GNF';
    const kind = args.kind === 'import' ? 'import' : 'market';
    const status = args.arrived === true ? 'received' : args.arrived === false ? 'ordered' : kind === 'import' ? 'ordered' : 'received';
    let rate = 1, autoRate = false;
    if (fx){ rate = n(args.rate) > 0 ? n(args.rate) : currency === 'USD' ? todayRate(D) : 0; autoRate = !(n(args.rate) > 0); if (!(rate > 0)) return fail(w.needRate(currency)); }
    const lines = [], fresh = {}; // fresh: line index -> new product to add with the purchase
    for (const [idx, it] of raw.entries()){
      const named = it.new_name || it.product_query || '';
      const fp = it.new_product ? {} : findProduct(S, {id: it.product_id, candidates: it.candidate_ids, query: it.product_query || it.new_name}, aliases.products);
      const newBtn = named ? [{label: w.newProdBtn(prodName(newProductFrom(S, it))), set: {item: idx, new_product: true}}] : [];
      if (fp.options) return ask('product', named, (fp.partial ? w.closeProduct : w.chooseProduct)(named), [...fp.options.map(k => ({label: prodName(S.products[k]), set: {item: idx, product_id: k}})), ...(fp.partial ? newBtn : [])]);
      let p;
      if (fp.id) p = S.products[fp.id];
      else if (it.new_product || (it.new_name && !it.product_id)){
        const np = newProductFrom(S, it);
        if (!np.name) return fail(w.needName);
        const dup = findDup(S, np.name, np.brand, np.sku);
        if (dup && dup[1].active !== false) p = S.products[dup[0]], fp.id = dup[0];
        else if (dup) return fail(w.existsHidden(prodName(dup[1])));
        else { fresh[idx] = np; p = np; }
      } else if (newBtn.length) return ask('product', named, w.noProductOther(named), newBtn);
      else return fail(w.noItemsBuy);
      const q = n(it.qty); if (!(q > 0)) return fail(w.badQty(prodName(p)));
      let price = n(it.unit_price);
      if (!(price > 0) && n(it.line_total) > 0) price = n(it.line_total) / q;
      if (!(price > 0) && !fx) price = +p.cost || 0;
      if (!(price > 0)) return fail(w.noCostPrice(prodName(p)));
      lines.push({productId: fp.id || '', qty: r3(q), price: fx ? r2(price) : Math.round(price)});
    }
    const extras = (Array.isArray(args.extras) ? args.extras : []).filter(x => n(x.amount) > 0).map(x => ({label: String(x.label || '').trim().slice(0, 60) || 'Other cost', amount: Math.round(n(x.amount)), accountId: x.not_paid ? '' : pickAccount(S, x.account_id)}));
    const c = ctx.core.purchaseCalc({currency, rate, lines, extras, payments: {}});
    // what is paid to the supplier now, in the paying account's currency and in GNF (as the app's purchase form)
    const payAcc = pickAnyAccount(S, args.account_id), usd = accCur(S, payAcc) === 'USD';
    const part = args.paid_in_full === false || (args.paid_amount != null && args.paid_amount !== '' && !args.paid_in_full);
    let pr = 0;
    if (usd){ pr = n(args.pay_rate) > 0 ? n(args.pay_rate) : currency === 'USD' ? rate : todayRate(D); if (!(pr > 0)) return fail(w.needRate('USD')); }
    let accAmt, gnfAmt;
    if (part){ accAmt = Math.max(0, n(args.paid_amount) || 0); if (usd) accAmt = r2(accAmt); else accAmt = Math.round(accAmt); gnfAmt = usd ? Math.round(accAmt * pr) : accAmt; }
    else if (!usd){ accAmt = gnfAmt = Math.round(c.goods); }
    else { accAmt = currency === 'USD' ? r2(sum(lines, l => l.qty * l.price)) : r2(c.goods / pr); gnfAmt = Math.round(c.goods); }
    if (gnfAmt > c.goods + 0.5) return fail(w.tooMuchPaid(gnf(c.goods)));
    const payment = accAmt > 0 ? {amount: Math.round(gnfAmt), ...(usd ? {fxAmount: accAmt, rate: pr} : {}), accountId: payAcc} : null;
    const plan = {supplier, kind, currency, rate, status, lines, extras, payment, fresh, ref: String(args.ref || '').trim().slice(0, 60), date, note: String(args.note || '').slice(0, 200)};
    const owed = c.goods - (payment ? payment.amount : 0), warns = [];
    const pOf = i => fresh[i] || S.products[lines[i].productId];
    c.lines.forEach((l, i) => { const p = pOf(i); if (+p.price > 0 && l.unit > +p.price) warns.push(w.unitVsPrice(esc(prodName(p)), gnf(l.unit), gnf(p.price))); });
    for (const [i, np] of Object.entries(fresh)){ warns.unshift(w.newLine(esc(prodName(np)), np.price ? gnf(np.price) : '')); if (!np.price) warns.push(w.noSalePrice); }
    const who = supplier.id ? `🏪 ${esc(S.suppliers[supplier.id].name)}` : supplier.newName ? `🏪 ${esc(supplier.newName)} (${w.newSup})` : `🏪 ${w.noSup}`;
    const payLine = !payment ? `${w.allCreditSup}: <b>${gnf(c.goods)}</b>`
      : `${w.paidSup}: ${usd ? `${fa(payment.fxAmount, 'USD')} × ${gnf(pr)} = ` : ''}${gnf(payment.amount)} ${w.from} ${esc(accName(S, payAcc))}${owed > 0.5 ? ` · ${w.weOweAfter}: <b>${gnf(owed)}</b>` : ''}`;
    const text = [`📦 <b>${w.purchase}</b>${kind === 'import' ? ' · Import' : ''} — ${w.confirm}`, who,
      ...lines.map((l, i) => `• ${fresh[i] ? '🆕 ' : ''}${esc(prodName(pOf(i)))} × ${qty(l.qty)} × ${fx ? curAmt(l.price, currency) : gnf(l.price)} = ${gnf(c.lines[i].goods)}`),
      fx ? w.rateLine(currency, rate, autoRate) : '',
      ...extras.map(x => `+ ${esc(x.label)}: ${gnf(x.amount)} ${x.accountId ? `${w.from} ${esc(accName(S, x.accountId))}` : `(${w.notPaid})`}`),
      `${w.goods}: <b>${gnf(c.goods)} GNF</b>${extras.length ? ` · ${w.landed}: <b>${gnf(c.landed)} GNF</b>` : ''}`, payLine,
      status === 'ordered' ? w.inTransit : '', plan.ref ? `Réf. ${esc(plan.ref)}` : '', plan.note ? `${w.note}: ${esc(plan.note)}` : '', dateLine, ...warns].filter(Boolean).join('\n');
    return {ok: true, kind: 'purchase', lang, plan, text};
  }

  if (fn === 'record_supplier_payment'){
    const amount = n(args.amount); if (!(amount > 0)) return fail(w.badAmount);
    const sname = String(args.supplier_name || '').trim();
    const fs = findSupplier(S, {id: args.supplier_id, name: sname}, aliases.suppliers);
    if (fs.options) return ask('supplier', sname, w.chooseSupplier(sname), fs.options.map(k => ({label: S.suppliers[k].name, set: {supplier_id: k}})));
    if (!fs.id) return fail(w.noSupplier(sname));
    const sid = fs.id, sup = S.suppliers[sid], accountId = pickAnyAccount(S, args.account_id), usd = accCur(S, accountId) === 'USD';
    let rate = 0;
    if (usd){ rate = n(args.rate) > 0 ? n(args.rate) : todayRate(D); if (!(rate > 0)) return fail(w.needRate('USD')); }
    const total = usd ? Math.round(amount * rate) : Math.round(amount);
    // what is owed: old debts first, then unpaid purchases, oldest first (as the app offers them); a named purchase goes first
    const olds = D.supDebts.filter(d => d.supplierId === sid && d.balance > 0.5).sort((a, b) => String(a.date).localeCompare(String(b.date))).map(d => ({col: 'supdebts', id: d.id, bal: d.balance, label: `${w.oldDebt}${d.note ? ' · ' + d.note : ''}`}));
    let buys = Object.entries(S.purchases).filter(([pid, p]) => p.supplierId === sid && D.pc[pid] && D.pc[pid].balance > 0.5).sort((a, b) => String(a[1].date).localeCompare(String(b[1].date))).map(([pid, p]) => ({col: 'purchases', id: pid, bal: D.pc[pid].balance, label: `${p.ref || (p.kind === 'import' ? 'Import' : w.purchase)} · ${dayLabel(p.date, wd)}`, ref: p.ref || ''}));
    let targets = [...olds, ...buys];
    const refQ = norm(args.ref);
    if (refQ){ const hit = targets.filter(t => t.ref && norm(t.ref).includes(refQ)); targets = [...hit, ...targets.filter(t => !hit.includes(t))]; }
    const owed = sum(targets, t => t.bal);
    if (owed <= 0.5) return fail(w.oweNothing(sup.name));
    if (total > owed + 0.5) return fail(w.tooMuchSup(sup.name, gnf(owed)));
    let rest = total; const parts = [];
    for (const t of targets){ if (rest <= 0.5) break; const take = Math.min(rest, Math.round(t.bal)); parts.push({col: t.col, id: t.id, amount: take, label: t.label}); rest -= take; }
    if (rest > 0.5) parts[parts.length - 1].amount += rest;
    if (usd){ let left = r2(amount); parts.forEach((pt, i) => { pt.fx = i === parts.length - 1 ? r2(left) : r2(amount * pt.amount / total); left -= pt.fx; }); }
    const plan = {supplierId: sid, accountId, usd, rate, parts: parts.map(({col, id, amount, fx}) => ({col, id, amount, ...(usd ? {fx} : {})})), date, note: String(args.note || '').slice(0, 200)};
    const text = [`💸 <b>${w.supPayment}</b> — ${w.confirm}`, `🏪 ${esc(sup.name)}`,
      `<b>${usd ? `${fa(r2(amount), 'USD')} × ${gnf(rate)} = ` : ''}${gnf(total)} GNF</b> ${w.from} ${esc(accName(S, accountId))}`,
      ...parts.map(pt => `• ${w.appliedTo} ${esc(pt.label)}: ${gnf(pt.amount)}`),
      `${w.weOweNow}: ${gnf(owed)} → ${w.owesAfter}: <b>${gnf(owed - total)}</b>`, plan.note ? `${w.note}: ${esc(plan.note)}` : '', dateLine].filter(Boolean).join('\n');
    return {ok: true, kind: 'supplier_payment', lang, plan, text};
  }

  if (fn === 'record_transfer'){
    const accs = activeAccounts(S), ok_ = id => id && S.accounts[id] && S.accounts[id].active !== false;
    const from = ok_(args.from_account_id) ? args.from_account_id : '', to = ok_(args.to_account_id) ? args.to_account_id : '';
    const label = k => `${accFr(S.accounts[k].name)}${accCur(S, k) === 'USD' ? ' (USD)' : ''}`;
    if (!from) return ask('from', '', w.whichFrom, accs.filter(([k]) => k !== to).map(([k]) => ({label: label(k), set: {from_account_id: k}})));
    if (!to) return ask('to', '', w.whichTo, accs.filter(([k]) => k !== from).map(([k]) => ({label: label(k), set: {to_account_id: k}})));
    if (from === to) return fail(w.sameAcc);
    const cf = accCur(S, from), ct = accCur(S, to), fx = cf !== ct;
    let amount = n(args.amount); if (!(amount > 0)) return fail(w.badAmount);
    amount = cf === 'USD' ? r2(amount) : Math.round(amount);
    let rate = 0, autoRate = false;
    if (fx){ rate = n(args.rate) > 0 ? n(args.rate) : todayRate(D); autoRate = !(n(args.rate) > 0); if (!(rate > 0)) return fail(w.needRate('USD')); }
    const toAmount = !fx ? amount : cf === 'GNF' ? r2(amount / rate) : Math.round(amount * rate);
    const fee = Math.max(0, cf === 'USD' ? r2(n(args.fee) || 0) : Math.round(n(args.fee) || 0));
    const after = ((D.acc[from] || {}).bal || 0) - amount - fee;
    const plan = {from, to, amount, toAmount, rate: fx ? rate : 0, fee, date, note: String(args.note || '').slice(0, 200)};
    const text = [`🔁 <b>${w.transfer}</b> — ${w.confirm}`, `${esc(accName(S, from))} → ${esc(accName(S, to))}`,
      `<b>${fa(amount, cf)}</b>${fx ? ` · ${esc(accName(S, to))} ${w.receives} <b>${fa(toAmount, ct)}</b>` : ''}`, fx ? w.rateLine('USD', rate, autoRate) : '',
      fee ? `${w.fee}: ${fa(fee, cf)}` : '', `${esc(accName(S, from))} — ${w.balAfter}: ${fa(after, cf)}`, after < 0 ? w.negWarn(accName(S, from)) : '',
      plan.note ? `${w.note}: ${esc(plan.note)}` : '', dateLine].filter(Boolean).join('\n');
    return {ok: true, kind: 'transfer', lang, plan, text};
  }

  if (fn === 'receive_purchase'){
    let transit = Object.entries(S.purchases).filter(([, p]) => p.status !== 'received').sort((a, b) => String(a[1].date).localeCompare(String(b[1].date)));
    if (args.purchase_id) transit = transit.filter(([k]) => k === args.purchase_id);
    else {
      const sname = String(args.supplier_name || '').trim();
      if (args.supplier_id || sname){ const fs = findSupplier(S, {id: args.supplier_id, name: sname}, aliases.suppliers); const ids = fs.id ? [fs.id] : fs.options || []; if (ids.length) transit = transit.filter(([, p]) => ids.includes(p.supplierId)); }
      const refQ = norm(args.ref); if (refQ){ const hit = transit.filter(([, p]) => norm(p.ref).includes(refQ)); if (hit.length) transit = hit; }
    }
    if (!transit.length) return fail(w.nothingTransit);
    const lbl = ([, p]) => `${p.ref || (p.kind === 'import' ? 'Import' : w.purchase)} · ${(S.suppliers[p.supplierId] || {}).name || w.noSup} · ${dayLabel(p.date, wd)}`;
    if (transit.length > 1) return ask('purchase', '', w.chooseTransit, transit.slice(0, 6).map(e => ({label: lbl(e), set: {purchase_id: e[0]}})));
    const [pid, p] = transit[0];
    const plan = {purchaseId: pid, date: date < p.date ? p.date : date};
    const text = [`📦 <b>${w.receive}</b> — ${w.confirm}`, `🏪 ${esc(lbl(transit[0]))}`,
      ...(p.lines || []).map(l => `• ${esc(S.products[l.productId] ? prodName(S.products[l.productId]) : '?')} × ${qty(+l.qty || 0)}`), w.arrivedNow, dateLine].filter(Boolean).join('\n');
    return {ok: true, kind: 'receive', lang, plan, text};
  }

  if (fn === 'record_rate'){
    const rate = Math.round(n(args.rate) * 100) / 100; if (!(rate > 0)) return fail(w.badAmount);
    const prev = S.rates[date], was = prev && +prev.rate ? +prev.rate : todayRate(D);
    const plan = {date, rate};
    const text = [`💱 <b>${w.rateT}</b> — ${w.confirm}`, `1 USD = <b>${gnf(rate)} GNF</b>${was ? ` (${w.rateWas} ${gnf(was)})` : ''}`, dateLine].filter(Boolean).join('\n');
    return {ok: true, kind: 'rate', lang, plan, text};
  }

  if (fn === 'record_product'){
    const name = cap(String(args.name || '').trim()).slice(0, 80), brand = String(args.brand || '').trim().slice(0, 40), sku = String(args.model || '').trim().slice(0, 40);
    if (!name) return fail(w.needName);
    const dup = findDup(S, name, brand, sku);
    if (dup) return fail(dup[1].active === false ? w.existsHidden(prodName(dup[1])) : w.exists(prodName(dup[1])));
    const special = !!args.special, unit = UNITS.includes(args.unit) ? args.unit : special ? 'lot' : 'piece';
    const price = special ? 0 : Math.max(0, Math.round(n(args.price) || 0)), cost = special ? 0 : Math.max(0, Math.round(n(args.cost) || 0)), min = special ? 0 : Math.max(0, n(args.min) || 0);
    const open = special ? 0 : Math.max(0, r3(n(args.qty_in_stock) || 0));
    const plan = {name, brand, sku, category: String(args.category || '').trim().slice(0, 40), unit, price, cost, min, open, special, note: String(args.note || '').slice(0, 200)};
    const text = [`🆕 <b>${w.newProduct}</b> — ${w.confirm}`, `<b>${esc(prodName(plan))}</b>`, plan.category ? `${w.catL}: ${esc(plan.category)}` : '', `${w.unitL}: ${UNIT_FR[unit]}`,
      special ? w.specialL : `${w.priceL}: <b>${price ? gnf(price) + ' GNF' : '—'}</b>`, !special && cost ? `${w.costL}: ${gnf(cost)}` : '', min ? `${w.minL}: ${qty(min)}` : '',
      !special ? `${w.openL}: ${qty(open)}` : '', plan.note ? `${w.note}: ${esc(plan.note)}` : '', !special && !price ? w.noSalePrice : '', !special && price && cost && price < cost ? w.belowAvg(gnf(cost)) : ''].filter(Boolean).join('\n');
    return {ok: true, kind: 'product', lang, plan, text};
  }

  if (fn === 'change_product' || fn === 'record_stock'){
    const fp = findProduct(S, {id: args.product_id, candidates: args.candidate_ids, query: args.product_query}, aliases.products);
    if (fp.options) return ask('product', args.product_query, (fp.partial ? w.closeProduct : w.chooseProduct)(args.product_query), fp.options.map(k => ({label: prodName(S.products[k]), set: {product_id: k}})));
    if (!fp.id) return fail(w.noProductOther(args.product_query || ''));
    const pid = fp.id, p = S.products[pid], x = D.prod[pid] || {stock: 0, avg: 0, avail: 0, reserved: 0};

    if (fn === 'change_product'){
      const ch = {};
      for (const [k, v] of [['price', args.price], ['cost', args.cost], ['min', args.min]]) if (v != null && v !== '' && n(v) >= 0 && n(v) !== (+p[k] || 0)) ch[k] = k === 'min' ? n(v) : Math.round(n(v));
      for (const [k, v] of [['name', args.name], ['brand', args.brand], ['sku', args.model]]) if (v != null && String(v).trim() && !same(v, p[k])) ch[k] = k === 'name' ? cap(String(v).trim()).slice(0, 80) : String(v).trim().slice(0, 40);
      if (args.unit && UNITS.includes(args.unit) && args.unit !== (p.unit || 'piece')) ch.unit = args.unit;
      if (!Object.keys(ch).length) return fail(w.nothingToChange);
      // the cost of stock comes from its entries: a wrong cost is replaced on the entry it was typed on (never averaged)
      if ('cost' in ch && x.costQty > 0){
        const srcs = ctx.core.costSources(D, pid), adjs = srcs.filter(e => e.kind === 'adj'), buys = srcs.filter(e => e.kind === 'purchase');
        let entry = args.entry_id && adjs.find(e => e.id === args.entry_id);
        if (!entry && adjs.length === 1 && !buys.length) entry = adjs[0];
        if (!entry && !adjs.length) return fail(w.costInPurchase([buys[0].ref, (S.suppliers[buys[0].supplierId] || {}).name, dayLabel(buys[0].date, wd)].filter(Boolean).join(' · ')));
        if (!entry) return ask('entry', '', w.whichEntry, adjs.slice(0, 6).map(e => ({label: `${(REASON[lang] || REASON.fr)[e.reason] || e.reason} · ${dayLabel(e.date, wd)} · ${qty(e.qty)} × ${e.unit ? gnf(e.unit) : '—'}`, set: {entry_id: e.id}})));
        const fx = ctx.core.costFixPlan(D, pid, entry.id, ch.cost);
        const rest = {...ch}; delete rest.cost;
        const plan = {productId: pid, fix: fx, changes: rest, before: Object.fromEntries(Object.keys(rest).map(k => [k, p[k] ?? '']))};
        const delta = sum(fx.sales, y => y.qty * (y.newCost - y.oldCost));
        const text = [`✏️ <b>${w.costFix}</b> — ${w.confirm}`, `<b>${esc(prodName(p))}</b>`,
          `${w.costFrom}: ${esc((REASON[lang] || REASON.fr)[fx.reason] || fx.reason)} · ${dayLabel(fx.date, wd)} · ${qty(fx.qty)} × ${gnf(fx.oldCost)} → <b>${gnf(fx.newCost)}</b>`,
          `${w.avgL}: ${gnf(fx.oldAvg)} → <b>${gnf(fx.newAvg)}</b>`,
          ...(fx.sales.length ? [`${w.salesFixed}:`, ...fx.sales.slice(0, 8).map(y => `• ${invNo(y.no, y.series)} · ${dayLabel(y.date, wd)} · ${qty(y.qty)} × ${gnf(y.oldCost)} → ${gnf(y.newCost)}`), `${w.profitChange}: <b>${delta > 0 ? '−' : '+'}${gnf(Math.abs(delta))}</b>`] : [w.noSalesFix])].join('\n');
        return {ok: true, kind: 'cost_fix', lang, plan, text};
      }
      const next = {...p, ...ch};
      if ('name' in ch || 'brand' in ch || 'sku' in ch){ const dup = findDup(S, next.name, next.brand, next.sku, pid); if (dup) return fail(w.exists(prodName(dup[1]))); }
      const label = {price: w.priceL, cost: w.costL, min: w.minL, name: 'Nom', brand: 'Marque', sku: 'Modèle', unit: w.unitL};
      const show = (k, v) => k === 'price' || k === 'cost' ? (v ? gnf(v) : '—') : k === 'min' ? qty(+v || 0) : k === 'unit' ? UNIT_FR[v || 'piece'] : esc(v || '—');
      const plan = {productId: pid, changes: ch, before: Object.fromEntries(Object.keys(ch).map(k => [k, p[k] ?? (k === 'unit' ? 'piece' : ['price', 'cost', 'min'].includes(k) ? 0 : '')]))};
      const text = [`✏️ <b>${w.changeProduct}</b> — ${w.confirm}`, `<b>${esc(prodName(p))}</b>`,
        ...Object.keys(ch).map(k => `${label[k]}: ${show(k, plan.before[k])} → <b>${show(k, ch[k])}</b>`),
        'price' in ch && x.avg > 0 && ch.price < x.avg ? w.belowAvg(gnf(x.avg)) : ''].filter(Boolean).join('\n');
      return {ok: true, kind: 'product_change', lang, plan, text};
    }

    if (p.special) return fail(w.specialNoStock(prodName(p)));
    const reason = ADJ_REASONS_OK(args.reason) ? args.reason : (args.counted != null && args.counted !== '' ? 'Stock count correction' : 'Other decrease');
    let q;
    if (reason === 'Stock count correction'){
      const counted = n(args.counted != null && args.counted !== '' ? args.counted : args.qty);
      if (!(counted >= 0)) return fail(w.needCount);
      q = r3(counted - x.stock);
      if (!q) return fail(w.countSame(prodName(p)));
    } else {
      q = n(args.qty); if (!(q > 0)) return fail(w.needCount);
      q = r3(DECREASE.includes(reason) ? -q : q);
    }
    const unitCost = q > 0 ? (n(args.unit_cost) > 0 ? Math.round(n(args.unit_cost)) : (+p.cost || Math.round(x.avg || 0))) : 0;
    const plan = {productId: pid, qty: q, unitCost, reason, date, note: String(args.note || '').slice(0, 200)};
    const text = [`📋 <b>${w.stockFix}</b> — ${w.confirm}`, `<b>${esc(prodName(p))}</b> · ${esc((REASON[lang] || REASON.fr)[reason])}`,
      `${w.stockNow}: ${qty(x.stock)} → ${w.stockAfter}: <b>${qty(r3(x.stock + q))}</b> (${q > 0 ? '+' : ''}${qty(q)})`,
      q > 0 && unitCost ? `${w.costL}: ${gnf(unitCost)}` : '', plan.note ? `${w.note}: ${esc(plan.note)}` : '', dateLine].filter(Boolean).join('\n');
    return {ok: true, kind: 'stock', lang, plan, text};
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
    return {writes, undo, label: invNo(no, series), target: {col: 'sales', id}};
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
  if (kind === 'purchase'){
    let supplierId = plan.supplier.id || null;
    if (supplierId && !S.suppliers[supplierId]) throw new Error('supplier gone');
    if (!supplierId && plan.supplier.newName){
      supplierId = uid();
      writes.push({col: 'suppliers', id: supplierId, data: {name: plan.supplier.newName, phone: '', kind: plan.kind, location: '', note: 'Added by voice (Telegram)', editedAt: at}});
    }
    const lines = plan.lines.map((l, i) => {
      const np = (plan.fresh || {})[i];
      if (!np){ if (!S.products[l.productId]) throw new Error('product gone'); return l; }
      if (findDup(S, np.name, np.brand, np.sku)) throw new Error(`${prodName(np)} already exists`);
      const pid = uid();
      const c = ctx.core ? ctx.core.purchaseCalc({currency: plan.currency, rate: plan.rate, lines: plan.lines, extras: plan.extras, payments: {}}).lines[i] : null;
      writes.push({col: 'products', id: pid, data: {name: np.name, sku: np.sku, category: np.category, brand: np.brand, unit: 'piece', price: np.price, cost: Math.round(c ? c.unit : l.price), min: 0, note: '', special: false, active: true, editedAt: at, createdAt: at, by, via: 'telegram'}, mustNotExist: true});
      undo.push({col: 'products', id: pid, del: true});
      return {...l, productId: pid};
    });
    const payments = plan.payment ? {[uid()]: {...plan.payment, method: (S.accounts[plan.payment.accountId] || {}).name || 'Cash', date: plan.date || today, note: 'Paid with the purchase', by, at}} : {};
    const id = uid(), date = plan.date || today;
    writes.push({col: 'purchases', id, data: {date, ref: plan.ref || '', supplierId, kind: plan.kind, currency: plan.currency, rate: plan.currency === 'GNF' ? 1 : plan.rate,
      status: plan.status, receivedDate: plan.status === 'received' ? date : '', lines, extras: plan.extras.map(x => ({label: x.label, amount: x.amount, accountId: x.accountId || '', paidDate: ''})),
      payments, note: plan.note || '', by, createdAt: at, editedAt: at, via: 'telegram'}, mustNotExist: true});
    undo.push({col: 'purchases', id, del: true});
    return {writes, undo, label: '', target: {col: 'purchases', id}};
  }
  if (kind === 'supplier_payment'){
    for (const pt of plan.parts){
      const left = pt.col === 'purchases' ? (D.pc[pt.id] || {}).balance : ((D.supDebts.find(d => d.id === pt.id) || {}).balance);
      if (!(left + 0.5 >= pt.amount)) throw new Error('already paid');
      const key = uid();
      writes.push({col: pt.col, id: pt.id, data: {payments: {[key]: {amount: pt.amount, ...(plan.usd ? {fxAmount: pt.fx, rate: plan.rate} : {}), accountId: plan.accountId, method: (S.accounts[plan.accountId] || {}).name || 'Cash', date: plan.date || today, note: plan.note || '', by, at}}}, paths: [['payments', key]]});
      undo.push({col: pt.col, id: pt.id, field: 'payments', key});
    }
    return {writes, undo, label: ''};
  }
  if (kind === 'product'){
    if (findDup(S, plan.name, plan.brand, plan.sku)) throw new Error(`${prodName(plan)} already exists`);
    const pid = uid();
    writes.push({col: 'products', id: pid, data: {name: plan.name, sku: plan.sku, category: plan.category, brand: plan.brand, unit: plan.unit, price: plan.price, cost: plan.cost, min: plan.min, note: plan.note || '', special: plan.special, active: true, editedAt: at, createdAt: at, by, via: 'telegram'}, mustNotExist: true});
    undo.push({col: 'products', id: pid, del: true});
    if (plan.open > 0){
      const aid = uid();
      writes.push({col: 'adjustments', id: aid, data: {date: today, productId: pid, qty: plan.open, unitCost: plan.cost || 0, reason: 'Opening stock', note: '', by, at, via: 'telegram'}, mustNotExist: true});
      undo.push({col: 'adjustments', id: aid, del: true});
    }
    return {writes, undo, label: ''};
  }
  if (kind === 'product_change'){
    const p = S.products[plan.productId];
    if (!p) throw new Error('product gone');
    const keys = Object.keys(plan.changes);
    writes.push({col: 'products', id: plan.productId, data: {...plan.changes, editedAt: at}, paths: [...keys, 'editedAt'].map(k => [k])});
    undo.push({col: 'products', id: plan.productId, restore: plan.before});
    return {writes, undo, label: ''};
  }
  if (kind === 'cost_fix'){
    const f = plan.fix, a = S.adjustments[f.adjId];
    if (!a || (+a.unitCost || 0) !== f.oldCost) throw new Error('entry changed');
    writes.push({col: 'adjustments', id: f.adjId, data: {unitCost: f.newCost, costWas: f.oldCost, costFixedAt: at, costFixedBy: by}, paths: [['unitCost'], ['costWas'], ['costFixedAt'], ['costFixedBy']]});
    undo.push({col: 'adjustments', id: f.adjId, restore: {unitCost: f.oldCost}});
    const prodCh = {...plan.changes, cost: f.newCost};
    writes.push({col: 'products', id: plan.productId, data: {...prodCh, editedAt: at}, paths: [...Object.keys(prodCh), 'editedAt'].map(k => [k])});
    undo.push({col: 'products', id: plan.productId, restore: {...plan.before, cost: +(S.products[plan.productId] || {}).cost || 0}});
    const bySale = {};
    for (const y of f.sales) (bySale[y.id] = bySale[y.id] || []).push(y);
    for (const [sid, ys] of Object.entries(bySale)){
      const sale = S.sales[sid]; if (!sale || sale.void) continue;
      const old = (sale.items || []).map(i => ({...i})), items = old.map(i => ({...i}));
      for (const y of ys){ if (!items[y.idx] || items[y.idx].productId !== plan.productId) throw new Error('sale changed'); items[y.idx] = {...items[y.idx], cost: y.newCost, costWas: items[y.idx].costWas ?? y.oldCost, costFixedAt: at, costFixedBy: by}; }
      writes.push({col: 'sales', id: sid, data: {items, editedAt: at}, paths: [['items'], ['editedAt']]});
      undo.push({col: 'sales', id: sid, restore: {items: old}});
    }
    return {writes, undo, label: ''};
  }
  if (kind === 'stock'){
    if (!S.products[plan.productId]) throw new Error('product gone');
    const id = uid();
    writes.push({col: 'adjustments', id, data: {date: plan.date || today, productId: plan.productId, qty: plan.qty, unitCost: plan.unitCost, reason: plan.reason, note: plan.note || '', by, at, via: 'telegram'}, mustNotExist: true});
    undo.push({col: 'adjustments', id, del: true}); // adjustments are removed, as the app has no void for them
    return {writes, undo, label: ''};
  }
  if (kind === 'transfer'){
    if (!S.accounts[plan.from] || !S.accounts[plan.to]) throw new Error('account gone');
    const id = uid();
    writes.push({col: 'transfers', id, data: {date: plan.date || today, from: plan.from, to: plan.to, amount: plan.amount, toAmount: plan.toAmount, rate: plan.rate || 0, fee: plan.fee || 0, note: plan.note || '', by, at, via: 'telegram'}, mustNotExist: true});
    undo.push({col: 'transfers', id});
    return {writes, undo, label: ''};
  }
  if (kind === 'receive'){
    const p = S.purchases[plan.purchaseId];
    if (!p) throw new Error('purchase gone');
    if (p.status === 'received') throw new Error('already received');
    writes.push({col: 'purchases', id: plan.purchaseId, data: {status: 'received', receivedDate: plan.date || today, editedAt: at}, paths: [['status'], ['receivedDate'], ['editedAt']]});
    undo.push({col: 'purchases', id: plan.purchaseId, restore: {status: p.status || 'ordered', receivedDate: p.receivedDate || ''}});
    return {writes, undo, label: ''};
  }
  if (kind === 'rate'){
    const prev = S.rates[plan.date];
    writes.push({col: 'rates', id: plan.date, data: {date: plan.date, rate: plan.rate, by, at, via: 'telegram'}, paths: [['date'], ['rate'], ['by'], ['at'], ['via']]});
    undo.push({col: 'rates', id: plan.date, restore: prev ? {date: prev.date || plan.date, rate: +prev.rate || 0, by: prev.by || '', at: prev.at || '', via: prev.via || ''} : {rate: 0}});
    return {writes, undo, label: ''};
  }
  throw new Error('unknown record');
}

// Undo = void, the way the app voids (nothing is deleted).
export function undoWrites(undo, by){
  const at = new Date().toISOString();
  return undo.flatMap(u => u.file ? removeFileWrites(u, by) : [u]).map(u => {
    if (u.data) return u; // already a write (documents)
    const field = u.delivery ? 'deliveries' : u.field, key = u.delivery || u.key;
    if (field) return {col: u.col, id: u.id, data: {[field]: {[key]: {void: true, voidAt: at, voidBy: by}}}, paths: [[field, key, 'void'], [field, key, 'voidAt'], [field, key, 'voidBy']]};
    if (u.del) return {col: u.col, id: u.id, data: {deleted: true, deletedAt: at, deletedBy: by}, paths: [['deleted'], ['deletedAt'], ['deletedBy']]}; // purchases are removed, as in the app
    if (u.restore) return {col: u.col, id: u.id, data: u.restore, paths: Object.keys(u.restore).map(k => [k])};
    return {col: u.col, id: u.id, data: {void: true, voidAt: at, voidBy: by}, paths: [['void'], ['voidAt'], ['voidBy']]};
  });
}

// Apply a tapped choice to the AI's answer, so the draft can be made again.
export function applyChoice(args, set){
  const a = JSON.parse(JSON.stringify(args || {}));
  if (set.item != null && Array.isArray(a.items) && a.items[set.item]){
    const it = a.items[set.item]; delete it.candidate_ids;
    if (set.new_product){ it.new_product = true; delete it.product_id; } else { it.product_id = set.product_id; delete it.new_product; }
  } else if (set.product_id) a.product_id = set.product_id;
  if (set.customer_id){ a.customer_id = set.customer_id; delete a.customer_new; }
  if (set.customer_new) a.customer_new = true;
  if (set.invoice_no) a.invoice_no = set.invoice_no;
  if (set.supplier_id){ a.supplier_id = set.supplier_id; delete a.supplier_new; }
  if (set.supplier_new) a.supplier_new = true;
  for (const k of ['purchase_id', 'from_account_id', 'to_account_id', 'target', 'entry_id']) if (set[k]) a[k] = set[k];
  return a;
}
