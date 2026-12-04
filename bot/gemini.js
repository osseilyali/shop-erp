// Turns a voice note (or a typed message) into one question the bot knows how to answer.
// Gemini listens to the audio itself, so Lebanese Arabic with French words mixed in works without a separate transcription step.
import { todayStr, EXP_CATS } from '../core.js';

const S_ = (description, extra = {}) => ({type: 'STRING', description, ...extra});
const PERIOD = {
  period: S_('Which period. "day" means one specific date given in `date`.', {enum: ['today', 'yesterday', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year', 'day', 'all']}),
  date: S_('YYYY-MM-DD, only when period is "day".')
};
const COMMON = {
  heard: S_('What the owner said, word for word: Arabic words in Arabic script, but names of people, products and brands in Latin letters with French spelling (Mamadou, Frigo Samsung), and every number as digits with spaces (3 000 000, 2).'),
  lang: S_('Language to answer in: "ar" if he spoke mostly Arabic (even with French words), "fr" if French, "en" if English.', {enum: ['ar', 'fr', 'en']})
};
// Everything the bot can record (each one shows a card and waits for ✅).
export const RECORDS = ['record_sale', 'record_expense', 'record_payment', 'record_delivery', 'record_purchase', 'record_supplier_payment', 'record_transfer', 'receive_purchase', 'record_rate', 'record_product', 'change_product', 'record_stock'];
export const UNITS = ['piece', 'box', 'carton', 'set', 'pair', 'meter', 'roll', 'bar', 'kg', 'liter', 'lot'];
export const ADJ_REASONS = ['Opening stock', 'Stock count correction', 'Damaged or lost', 'Own use', 'Other increase', 'Other decrease'];
const EDITS = {edits_card: {type: 'BOOLEAN', description: 'true when this message changes the card that is waiting for his ✅ (then give ALL the arguments, with the change applied); false or empty for a new, separate record.'}};
const fn = (name, description, props = {}, required = []) => ({name, description, parameters: {type: 'OBJECT', properties: {...props, ...(RECORDS.includes(name) ? EDITS : {}), ...COMMON}, required: [...required, 'heard', 'lang']}});

export const TOOLS = [
  fn('report', 'Sales, cost, gross profit, expenses and net profit for a period ("how much did we sell / earn today, this month…"). With detailed: every invoice with its profit, lines to check, money of the day.', {...PERIOD, detailed: {type: 'BOOLEAN', description: 'True when he asks for details ("بالتفصيل", "en détail", "each invoice", "شو بعنا وقدّيش ربحنا بكل فاتورة").'}}, ['period']),
  fn('best_sellers', 'Which products sold the most in a period.', PERIOD, ['period']),
  fn('expenses', 'What was spent (expenses by category) in a period.', PERIOD, ['period']),
  fn('stock', 'How many of a product are in stock, its price or cost. Use for "how many … are left", "do we have …".', {
    product_ids: {type: 'ARRAY', items: {type: 'STRING'}, description: 'Ids from the PRODUCTS list that match what he asked about. For a general word (e.g. "fridges", "LG") give every matching id, up to 20. Empty if nothing matches.'},
    query: S_('The product words in Latin letters, French spelling (e.g. "frigo LG").')
  }),
  fn('low_stock', 'Products that are running out / need to be reordered.'),
  fn('customer', 'How much one customer owes, his unpaid invoices and last payment.', {
    customer_id: S_('Id from the CUSTOMERS list, if one matches.'), query: S_('The customer name he said.')
  }),
  fn('debtors', 'All customers who owe money and the total ("who owes us", "credit").'),
  fn('supplier', 'What the shop owes suppliers. Give supplier_id or query for one supplier, nothing for all.', {
    supplier_id: S_('Id from the SUPPLIERS list, if he named one.'), query: S_('The supplier name he said.')
  }),
  fn('money', 'How much money is in the cash box, Orange Money, bank and the other accounts.', {account_id: S_('Id from the ACCOUNTS list if he asked about one account only.')}),
  fn('deliveries', 'Goods sold but not yet delivered / taken by customers.', {customer_id: S_('Id from the CUSTOMERS list if he asked about one customer.')}),
  fn('recent_sales', 'The latest invoices / sales.', {count: {type: 'INTEGER', description: 'How many, default 5.'}, customer_id: S_('Id from the CUSTOMERS list if he asked about one customer.')}),
  fn('record_sale', 'He SOLD something and wants it recorded ("بعت…", "j\'ai vendu…", "sajjel bay3"). Use only what he said; never invent prices or payments.', {
    items: {type: 'ARRAY', description: 'One entry per product sold.', items: {type: 'OBJECT', properties: {
      product_id: S_('Id from the PRODUCTS list when one product is clearly meant (spelling, language or plural may differ: still pick it). Empty if unsure.'),
      candidate_ids: {type: 'ARRAY', items: {type: 'STRING'}, description: 'When several products could be meant, their ids (up to 6), best first.'},
      product_query: S_('The product words in Latin letters, French spelling (e.g. "frigo Samsung RT-38", never Arabic script).'),
      qty: {type: 'NUMBER', description: 'How many.'},
      unit_price: {type: 'NUMBER', description: 'Price of ONE unit in GNF, only if he said it.'},
      line_total: {type: 'NUMBER', description: 'Price for the whole quantity in GNF, if he said a total instead of a unit price.'},
      cost_paid: {type: 'NUMBER', description: 'Only for special-order products: what he paid at the market for one unit, in GNF.'},
      cost_account_id: S_('Only for special-order products: id from ACCOUNTS he paid the market from.')
    }, required: ['qty']}},
    customer_id: S_('Id from the CUSTOMERS list if the buyer is a known customer.'),
    customer_name: S_('The buyer\'s name in Latin letters with French spelling (e.g. "Mamadou Bah", never Arabic script), if he said one (also for a new customer).'),
    paid_in_full: {type: 'BOOLEAN', description: 'True if the customer paid everything, or if he said nothing about payment.'},
    paid_amount: {type: 'NUMBER', description: 'Amount paid now in GNF when it is not everything: 0 for "دين / à crédit / ما دفع", or the advance he names.'},
    account_id: S_('Id from ACCOUNTS where the money went (Cash box unless he names Orange Money, MTN, bank…).'),
    discount: {type: 'NUMBER', description: 'Discount in GNF on the whole sale, if he said one.'},
    deliver_later: {type: 'BOOLEAN', description: 'True if the customer will take the goods later.'},
    date: S_('YYYY-MM-DD if he said another day (e.g. yesterday); otherwise leave empty.'),
    note: S_('Any short note he asked to add.')
  }, ['items']),
  fn('record_expense', 'He SPENT money for the shop and wants it recorded (rent, salaries, transport, electricity…).', {
    amount: {type: 'NUMBER', description: 'Amount in GNF.'},
    category: S_('Expense category.', {enum: EXP_CATS}),
    account_id: S_('Id from ACCOUNTS the money came from (Cash box unless he says otherwise).'),
    date: S_('YYYY-MM-DD if not today.'), note: S_('What it was for, in his words.')
  }, ['amount']),
  fn('record_payment', 'A CUSTOMER PAID money he owed (or paid in advance) and he wants it recorded.', {
    customer_id: S_('Id from the CUSTOMERS list.'), customer_name: S_('The customer name in Latin letters, French spelling.'),
    amount: {type: 'NUMBER', description: 'Amount in GNF.'},
    account_id: S_('Id from ACCOUNTS where the money went (Cash box unless he says otherwise).'),
    date: S_('YYYY-MM-DD if not today.'), note: S_('Optional note.')
  }, ['amount']),
  fn('record_delivery', 'Goods that were sold earlier with "deliver later" were DELIVERED / collected now.', {
    customer_id: S_('Id from the CUSTOMERS list.'), customer_name: S_('The customer name he said.'),
    invoice_no: S_('Invoice number if he said one (e.g. "A-000012" or "12").'),
    everything: {type: 'BOOLEAN', description: 'True if everything still waiting was delivered.'},
    items: {type: 'ARRAY', description: 'Only for a partial delivery: what was delivered.', items: {type: 'OBJECT', properties: {
      product_id: S_('Id from the PRODUCTS list.'), candidate_ids: {type: 'ARRAY', items: {type: 'STRING'}, description: 'Ids if several products could be meant.'}, product_query: S_('Product words he used, in Latin letters.'), qty: {type: 'NUMBER', description: 'How many.'}
    }, required: ['qty']}},
    date: S_('YYYY-MM-DD if not today.'), note: S_('Who collected it, truck…')
  }),
  fn('record_purchase', 'He BOUGHT goods for the shop from a supplier or the market ("اشتريت…", "جبت بضاعة…", "j\'ai acheté…"), or ordered an import (container). Use only what he said.', {
    supplier_id: S_('Id from the SUPPLIERS list if he named a known supplier.'),
    supplier_name: S_('The supplier name in Latin letters, French spelling, if he said one (also for a new supplier).'),
    items: {type: 'ARRAY', description: 'One entry per product bought.', items: {type: 'OBJECT', properties: {
      product_id: S_('Id from the PRODUCTS list when one product is clearly meant. Empty if unsure.'),
      candidate_ids: {type: 'ARRAY', items: {type: 'STRING'}, description: 'When several products could be meant, their ids (up to 6), best first.'},
      product_query: S_('The product words in Latin letters, French spelling (never Arabic script).'),
      qty: {type: 'NUMBER', description: 'How many.'},
      unit_price: {type: 'NUMBER', description: 'Price of ONE unit, in the purchase currency, if he said it.'},
      line_total: {type: 'NUMBER', description: 'Price for the whole quantity, in the purchase currency, if he said a total instead.'},
      new_name: S_('Only if this product is NOT in the PRODUCTS list: its name in French, without brand or model (e.g. "Frigo", "Robinet mélangeur").'),
      new_brand: S_('Only for a product not in the list: the brand (e.g. "Hisense"), if he said one.'),
      new_model: S_('Only for a product not in the list: the model or code (e.g. "RT-38"), if he said one.'),
      new_category: S_('Only for a product not in the list: a category from CATEGORIES, or a new short one.'),
      sale_price: {type: 'NUMBER', description: 'Only for a product not in the list: the price he will sell ONE at, in GNF, if he said it.'}
    }, required: ['qty']}},
    currency: S_('Currency of the supplier prices: GNF unless he says dollars ("دولار", "$"), euros, yuan or dirhams.', {enum: ['GNF', 'USD', 'EUR', 'CNY', 'AED']}),
    rate: {type: 'NUMBER', description: 'Exchange rate he said: GNF for 1 unit of the currency (e.g. 8650). Empty if he did not say.'},
    kind: S_('"import" for a container / shipment from abroad, "market" for goods bought locally (default).', {enum: ['market', 'import']}),
    arrived: {type: 'BOOLEAN', description: 'False if the goods are still on the way (in transit); true if they are in the shop. Leave empty if he did not say.'},
    extras: {type: 'ARRAY', description: 'Extra costs in GNF he named: transport, porters, freight, customs, transit agent…', items: {type: 'OBJECT', properties: {
      label: S_('What the cost is, in French or English (Transport, Loading & porters, Sea freight, Customs duties, Transit agent, Port & handling, Transport to shop…).'),
      amount: {type: 'NUMBER', description: 'Amount in GNF.'},
      account_id: S_('Id from ACCOUNTS (GNF) it was paid from; Cash box if he does not say.'),
      not_paid: {type: 'BOOLEAN', description: 'True if this cost is not paid yet.'}
    }, required: ['amount']}},
    paid_in_full: {type: 'BOOLEAN', description: 'True if he paid the supplier everything, or said nothing about payment.'},
    paid_amount: {type: 'NUMBER', description: 'What he paid the supplier now when not everything, in the currency of the account he paid from: 0 for "دين / à crédit / ما دفعت".'},
    account_id: S_('Id from ACCOUNTS he paid the supplier from (Cash box unless he names another; the dollar account if he paid in dollars).'),
    pay_rate: {type: 'NUMBER', description: 'Only when paid from a dollar account and he said the rate for that payment.'},
    ref: S_('Invoice, BL or container number if he said one.'),
    date: S_('YYYY-MM-DD if not today.'), note: S_('Optional note.')
  }, ['items']),
  fn('record_supplier_payment', 'He PAID a supplier money the shop owed ("دفعت لـ…", "j\'ai payé le fournisseur…").', {
    supplier_id: S_('Id from the SUPPLIERS list.'), supplier_name: S_('The supplier name in Latin letters, French spelling.'),
    amount: {type: 'NUMBER', description: 'Amount, in the currency of the account he paid from (dollars if from the dollar account).'},
    account_id: S_('Id from ACCOUNTS he paid from (Cash box unless he says otherwise).'),
    rate: {type: 'NUMBER', description: 'Only when paid in dollars and he said the rate.'},
    ref: S_('The purchase reference or container number if he named which purchase he is paying.'),
    date: S_('YYYY-MM-DD if not today.'), note: S_('Optional note.')
  }, ['amount']),
  fn('record_transfer', 'He MOVED money between two of the shop\'s accounts: cash to bank, bank to cash, Orange Money, or CHANGED dollars to francs / francs to dollars.', {
    from_account_id: S_('Id from ACCOUNTS the money left.'), to_account_id: S_('Id from ACCOUNTS the money went into.'),
    amount: {type: 'NUMBER', description: 'Amount taken out, in the currency of the account it left.'},
    rate: {type: 'NUMBER', description: 'GNF for 1 USD, only when the two accounts have different currencies and he said a rate.'},
    fee: {type: 'NUMBER', description: 'A withdrawal or bank fee, in the currency of the account the money left, if he said one.'},
    date: S_('YYYY-MM-DD if not today.'), note: S_('Optional note.')
  }, ['amount']),
  fn('receive_purchase', 'Goods that were ON THE WAY (an import / container in transit) ARRIVED at the shop ("وصل الكونتينر", "l\'import est arrivé").', {
    supplier_id: S_('Id from the SUPPLIERS list if he named the supplier.'), supplier_name: S_('Supplier name he said.'),
    ref: S_('Container or reference number if he said one.'),
    date: S_('YYYY-MM-DD if it arrived another day.')
  }),
  fn('record_rate', 'He gives today\'s DOLLAR RATE to use ("الدولار اليوم بـ 8700", "le dollar est à 8700").', {
    rate: {type: 'NUMBER', description: 'GNF for 1 USD.'}, date: S_('YYYY-MM-DD if not today.')
  }, ['rate']),
  fn('record_product', 'He wants to ADD A NEW PRODUCT to the list ("زيد منتج جديد…", "nouveau produit…"), without buying it now. If he bought it, use record_purchase instead.', {
    name: S_('Product name in French, without brand or model (e.g. "Frigo", "Tuyau PVC 32 mm").'),
    brand: S_('Brand, if he said one.'), model: S_('Model or code, if he said one.'),
    category: S_('A category from CATEGORIES, or a new short one.'),
    unit: S_('How it is sold.', {enum: UNITS}),
    price: {type: 'NUMBER', description: 'Sale price of one, in GNF.'}, cost: {type: 'NUMBER', description: 'Cost price of one, in GNF, if he said it.'},
    min: {type: 'NUMBER', description: 'Reorder when stock reaches this, if he said it.'},
    qty_in_stock: {type: 'NUMBER', description: 'How many are in the shop now, if he said it.'},
    special: {type: 'BOOLEAN', description: 'True for a special-order item bought at the market for a client, with no stock kept (like "Plomberie – divers").'},
    note: S_('Size, color, warranty…')
  }, ['name']),
  fn('change_product', 'He wants to CHANGE a product that exists: its sale price ("غيّر سعر…", "le prix du… passe à…"), cost price, reorder level, name, brand, model or unit.', {
    product_id: S_('Id from the PRODUCTS list.'), candidate_ids: {type: 'ARRAY', items: {type: 'STRING'}, description: 'Ids if several products could be meant.'},
    product_query: S_('The product words in Latin letters, French spelling.'),
    price: {type: 'NUMBER', description: 'New sale price in GNF.'}, cost: {type: 'NUMBER', description: 'The right cost price in GNF (a cost typed wrong is corrected where it was entered, never averaged).'}, min: {type: 'NUMBER', description: 'New reorder level.'},
    name: S_('New name, only if he renames it.'), brand: S_('New brand, only if he changes it.'), model: S_('New model or code, only if he changes it.'),
    unit: S_('New unit, only if he changes it.', {enum: UNITS})
  }),
  fn('record_stock', 'A STOCK CORRECTION: he counted a product ("عدّيت…", "j\'ai compté…"), or some broke / got lost, was taken for the shop or home, or he found extra.', {
    product_id: S_('Id from the PRODUCTS list.'), candidate_ids: {type: 'ARRAY', items: {type: 'STRING'}, description: 'Ids if several products could be meant.'},
    product_query: S_('The product words in Latin letters, French spelling.'),
    reason: S_('"Stock count correction" when he says how many he counted; "Damaged or lost", "Own use" or "Other decrease" to take some out; "Other increase" or "Opening stock" to add some.', {enum: ADJ_REASONS}),
    counted: {type: 'NUMBER', description: 'For a count: how many he counted on the shelf.'},
    qty: {type: 'NUMBER', description: 'For other reasons: how many to take out or add (a positive number).'},
    unit_cost: {type: 'NUMBER', description: 'For an increase: cost of one in GNF, if he said it.'},
    date: S_('YYYY-MM-DD if not today.'), note: S_('Optional note.')
  }),
  fn('record_request', 'He wants to record or change something the bot cannot do by voice yet: editing or cancelling an old invoice, a customer return, deleting something…', {what: S_('What he wanted to record, in a few words.')}),
  fn('business_brief', 'He wants the business view with advice: how the business is going and what to do ("شو رأيك بالشغل؟", "اعطيني ملخّص واقتراحات", "comment va le business", "que dois-je faire").'),
  fn('send_invoice', 'He wants an INVOICE as a PDF / to send to a customer ("ابعتلي facture…", "envoie-moi la facture de…").', {
    invoice_no: S_('Invoice number if he said one (e.g. "V-000012" or "12").'), customer_id: S_('Id from the CUSTOMERS list.'), customer_name: S_('The customer name he said, Latin letters.')
  }),
  fn('send_delivery_note', 'He wants the DELIVERY NOTE (bon de livraison) of a sale as a PDF.', {
    invoice_no: S_('Invoice number if he said one.'), customer_id: S_('Id from the CUSTOMERS list.'), customer_name: S_('The customer name he said, Latin letters.')
  }),
  fn('get_documents', 'He wants to SEE the photos / PDFs kept with a sale or a purchase ("فرجيني الوصل تبع…", "montre-moi les documents de…").', {
    invoice_no: S_('Invoice number if he said one.'), customer_id: S_('Id from the CUSTOMERS list.'), customer_name: S_('Customer name, Latin letters.'),
    supplier_id: S_('Id from the SUPPLIERS list, for a purchase.'), supplier_name: S_('Supplier name, Latin letters.'), ref: S_('Purchase reference or container number.')
  }),
  fn('cancel_card', 'He wants to drop the card that is waiting for his ✅ ("لا، الغيها", "شيلها", "annule"). Only when a card is waiting.'),
  fn('unclear', 'The audio is empty or not understandable, or he asked something unrelated to the shop.', {reason: S_('Short reason.')})
];

const line = (...xs) => xs.map(x => String(x ?? '').replace(/[|\n]/g, ' ').trim()).join(' | ');
export function systemPrompt(S, today = todayStr()){
  const shop = (S.settings && S.settings.shopName) || 'the shop';
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const prods = Object.entries(S.products).filter(([, p]) => p.active !== false).map(([id, p]) => line(id, p.name, p.brand, p.sku, p.category));
  const custs = Object.entries(S.customers).map(([id, c]) => line(id, c.name, c.phone));
  const sups = Object.entries(S.suppliers).map(([id, x]) => line(id, x.name));
  const accs = Object.entries(S.accounts).filter(([, a]) => a.active !== false).map(([id, a]) => line(id, a.name, a.currency || 'GNF'));
  const al = (S.bot && S.bot.aliases) || {};
  const known = [...Object.entries(al.products || {}).filter(([, id]) => S.products[id]).map(([k, id]) => `"${k}" = product ${id}`), ...Object.entries(al.customers || {}).filter(([, id]) => S.customers[id]).map(([k, id]) => `"${k}" = customer ${id}`)].slice(0, 120);
  return `You are the voice assistant of ${shop}, an appliance and plumbing shop in Conakry, Guinea. The owner talks to you in voice notes, mostly in Lebanese Arabic with French words mixed in (product names, numbers, "facture", "crédit"…). Sometimes he types.
Work out what he is asking and call exactly ONE function. Never invent numbers: the functions compute everything from the shop's records.
Today is ${days[new Date(today + 'T12:00:00Z').getUTCDay()]} ${today}. Money is in Guinean francs (GNF).
Lebanese/French hints: "قدّيش/addesh/combien" = how much; "بعنا/bi3na" = we sold; "ربحنا" = we earned (profit); "مبارح" = yesterday; "هالشهر" = this month; "باقي/reste" = left in stock; "عليه/دين/crédit" = owes; "برّاد/فريجيدير/frigo/réfrigérateur" = fridge; "غسّالة/machine à laver" = washing machine; "مكيّف/clim/climatiseur" = air conditioner; "حنفيّة/robinet" = tap; "تلفزيون/télé" = TV.
Writing rule: names of people, products, brands and accounts are always in Latin letters with French spelling, and numbers are always digits, even when he speaks Arabic.
Match products, customers, suppliers and accounts against the lists below by meaning and sound (spellings differ between Arabic and French; brands like سامسونغ = Samsung, ال جي = LG) and pass their ids.
To RECORD something, use record_sale, record_expense, record_payment, record_delivery, record_purchase (goods bought), record_supplier_payment, record_transfer (money between accounts, changing dollars), receive_purchase (goods in transit arrived), record_rate, record_product (new product), change_product (price or details) or record_stock (stock count or correction); anything else he wants to change goes to record_request. The owner confirms every record before it is saved, so fill only what he said.
Selling ("بعت") is record_sale; buying ("اشتريت/جبت") is record_purchase. Paying a supplier is record_supplier_payment; a customer paying us is record_payment.
Numbers: "مليون / million" = 1 000 000, "ألف / mille" = 1 000, "مليون ونص" = 1 500 000, "تلات ملايين" = 3 000 000. Amounts are in GNF unless he says dollars ("دولار", "$", "dollars"): sales and expenses are always GNF; purchases, supplier payments and transfers can be in dollars.
Payments: if he does not say how much the customer paid, the sale is paid in full; "دين / à crédit / ما دفع" means paid_amount 0. Money goes to or comes from the Cash box unless he names another account.
EXPENSE CATEGORIES: ${EXP_CATS.join(', ')}.
CATEGORIES (of products): ${[...new Set(['Appliances', 'Plumbing', ...Object.values(S.products).map(p => p.category).filter(Boolean)])].join(', ')}.
A product he buys that is not in the PRODUCTS list: leave product_id empty and fill new_name (and new_brand, new_model, sale_price if said).

PRODUCTS (id | name | brand | model | category):
${prods.join('\n') || '(none yet)'}

CUSTOMERS (id | name | phone):
${custs.join('\n') || '(none yet)'}

SUPPLIERS (id | name):
${sups.join('\n') || '(none yet)'}

ACCOUNTS (id | name | currency):
${accs.join('\n') || '(none yet)'}${known.length ? `\n\nWORDS THE OWNER USES (learned from his choices):\n${known.join('\n')}` : ''}`;
}

export class GeminiError extends Error { constructor(msg, status){ super(msg); this.status = status; } }

// Models to try in order. When one is overloaded or its free quota is used up, the next one answers;
// all of them listen to audio and pick functions. GEMINI_MODEL (optional secret) goes first.
const FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'];
export const modelsToTry = env => [...new Set([...(env.GEMINI_MODEL ? String(env.GEMINI_MODEL).split(/[\s,]+/) : []), ...FALLBACK_MODELS].filter(Boolean))];
const BUSY = new Set([429, 500, 502, 503, 504]);
const wait = ms => new Promise(r => setTimeout(r, ms));

// audio: {data: base64, mime} or null; text: typed message or null. Returns {name, args, model}.
// When a card is waiting for his ✅, the AI sees it, so "make it 4 million" or "she paid 2" changes that card.
export function waitingNote(w){
  if (!w) return '';
  return `A card is waiting for his ✅ (not saved yet): ${w.fn} ${JSON.stringify(w.args || {})}
If his message changes or completes that card (price, quantity, an item added or removed, customer, how much was paid, account, discount, date, delivery, note…), call ${w.fn} again with ALL its arguments, the change applied, and edits_card true. If he wants to drop it, call cancel_card. If it is a new, unrelated question or record, handle it normally (edits_card false).

`;
}
export async function understand(env, S, {audio, text, waiting}){
  const note = waitingNote(waiting);
  const parts = audio ? [{inline_data: {mime_type: audio.mime || 'audio/ogg', data: audio.data}}, {text: note + 'Voice note from the owner.'}] : [{text: note + String(text || '').slice(0, 2000)}];
  const body = JSON.stringify({
    system_instruction: {parts: [{text: systemPrompt(S)}]},
    contents: [{role: 'user', parts}],
    tools: [{function_declarations: TOOLS}],
    tool_config: {function_calling_config: {mode: 'ANY'}},
    generation_config: {temperature: 0}
  });
  const models = modelsToTry(env);
  let last = null;
  // every model once, then the first one again after a short pause
  for (const [n, model] of [...models, models[0]].entries()){
    if (n === models.length) await wait(1500);
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: {'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY}, body
    });
    const j = await res.json().catch(() => null);
    if (!res.ok){
      last = new GeminiError((j && j.error && j.error.message) || `Gemini error ${res.status}`, res.status);
      if (BUSY.has(res.status) || res.status === 404) continue; // busy, out of free quota, or a model name Google retired
      throw last;                                               // a wrong key or a bad request won't get better on another model
    }
    const call = (((j && j.candidates && j.candidates[0] && j.candidates[0].content) || {}).parts || []).map(p => p.functionCall || p.function_call).find(Boolean);
    if (!call) return {name: 'unclear', args: {lang: 'ar', heard: ''}, model};
    return {name: call.name, args: call.args || {}, model};
  }
  throw last || new GeminiError('Gemini did not answer', 503);
}
