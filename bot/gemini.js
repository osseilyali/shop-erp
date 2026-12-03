// Turns a voice note (or a typed message) into one question the bot knows how to answer.
// Gemini listens to the audio itself, so Lebanese Arabic with French words mixed in works without a separate transcription step.
import { todayStr } from '../core.js';

const S_ = (description, extra = {}) => ({type: 'STRING', description, ...extra});
const PERIOD = {
  period: S_('Which period. "day" means one specific date given in `date`.', {enum: ['today', 'yesterday', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year', 'day', 'all']}),
  date: S_('YYYY-MM-DD, only when period is "day".')
};
const COMMON = {
  heard: S_('What the owner said, word for word, in the language and script he used (Arabic script for Arabic words, Latin for French).'),
  lang: S_('Language to answer in: "ar" if he spoke mostly Arabic (even with French words), "fr" if French, "en" if English.', {enum: ['ar', 'fr', 'en']})
};
const fn = (name, description, props = {}, required = []) => ({name, description, parameters: {type: 'OBJECT', properties: {...props, ...COMMON}, required: [...required, 'heard', 'lang']}});

export const TOOLS = [
  fn('report', 'Sales, cost, gross profit, expenses and net profit for a period ("how much did we sell / earn today, this month…").', PERIOD, ['period']),
  fn('best_sellers', 'Which products sold the most in a period.', PERIOD, ['period']),
  fn('expenses', 'What was spent (expenses by category) in a period.', PERIOD, ['period']),
  fn('stock', 'How many of a product are in stock, its price or cost. Use for "how many … are left", "do we have …".', {
    product_ids: {type: 'ARRAY', items: {type: 'STRING'}, description: 'Ids from the PRODUCTS list that match what he asked about. For a general word (e.g. "fridges", "LG") give every matching id, up to 20. Empty if nothing matches.'},
    query: S_('The product words he used, cleaned up, in Latin letters if possible (e.g. "frigo LG").')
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
  fn('record_request', 'He wants to RECORD or CHANGE something (a sale, an expense, a payment, a delivery, a new product…). This bot can only answer questions for now.', {what: S_('What he wanted to record, in a few words.')}),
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
  return `You are the voice assistant of ${shop}, an appliance and plumbing shop in Conakry, Guinea. The owner talks to you in voice notes, mostly in Lebanese Arabic with French words mixed in (product names, numbers, "facture", "crédit"…). Sometimes he types.
Work out what he is asking and call exactly ONE function. Never invent numbers: the functions compute everything from the shop's records.
Today is ${days[new Date(today + 'T12:00:00Z').getUTCDay()]} ${today}. Money is in Guinean francs (GNF).
Lebanese/French hints: "قدّيش/addesh/combien" = how much; "بعنا/bi3na" = we sold; "ربحنا" = we earned (profit); "مبارح" = yesterday; "هالشهر" = this month; "باقي/reste" = left in stock; "عليه/دين/crédit" = owes; "برّاد/فريجيدير/frigo/réfrigérateur" = fridge; "غسّالة/machine à laver" = washing machine; "مكيّف/clim/climatiseur" = air conditioner; "حنفيّة/robinet" = tap; "تلفزيون/télé" = TV.
Match products, customers, suppliers and accounts against the lists below by meaning and sound (spellings differ between Arabic and French; brands like سامسونغ = Samsung, ال جي = LG) and pass their ids.
If he wants to record, sell, add, pay or change anything, call record_request.

PRODUCTS (id | name | brand | model | category):
${prods.join('\n') || '(none yet)'}

CUSTOMERS (id | name | phone):
${custs.join('\n') || '(none yet)'}

SUPPLIERS (id | name):
${sups.join('\n') || '(none yet)'}

ACCOUNTS (id | name | currency):
${accs.join('\n') || '(none yet)'}`;
}

export class GeminiError extends Error { constructor(msg, status){ super(msg); this.status = status; } }

// Models to try in order. When one is overloaded or its free quota is used up, the next one answers;
// all of them listen to audio and pick functions. GEMINI_MODEL (optional secret) goes first.
const FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'];
export const modelsToTry = env => [...new Set([...(env.GEMINI_MODEL ? String(env.GEMINI_MODEL).split(/[\s,]+/) : []), ...FALLBACK_MODELS].filter(Boolean))];
const BUSY = new Set([429, 500, 502, 503, 504]);
const wait = ms => new Promise(r => setTimeout(r, ms));

// audio: {data: base64, mime} or null; text: typed message or null. Returns {name, args, model}.
export async function understand(env, S, {audio, text}){
  const parts = audio ? [{inline_data: {mime_type: audio.mime || 'audio/ogg', data: audio.data}}, {text: 'Voice note from the owner.'}] : [{text: String(text || '').slice(0, 2000)}];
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
