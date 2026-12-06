// Shop ERP Telegram bot: the owner asks questions by voice note (Lebanese Arabic, French) or text and gets
// answers computed from the shop's records with the same calculations as the app (core.js).
// Runs as a Cloudflare Worker. Secrets (set in Cloudflare, never in this file):
//   TELEGRAM_TOKEN            from @BotFather
//   WEBHOOK_SECRET            any long random text; also protects the /setup address
//   PAIR_CODE                 the code a person sends once ("/start CODE") to get access
//   FIREBASE_SERVICE_ACCOUNT  the JSON key of a Firebase service account
//   ANTHROPIC_API_KEY         Claude, which works out the question (same account as Deftere)
//   OPENAI_API_KEY            OpenAI, which turns voice notes into text (same account as Deftere)
//   optional: CLAUDE_MODEL, OPENAI_TRANSCRIBE_MODEL, AI_PROVIDER ("claude" or "gemini"),
//             GEMINI_API_KEY and GEMINI_MODEL (Google instead of Claude + OpenAI), ALLOWED_USERS
import { makeCore, todayStr } from '../core.js';
import { loadRecords, asState, mergeDoc, getDoc, commit, Conflict, resetMirror } from './firestore.js';
import { makeDraft, buildWrites, undoWrites, rwords, applyChoice } from './record.js';
import { keyOf, hasOwnWords } from './match.js';
import { understand as geminiUnderstand, RECORDS } from './gemini.js';
import { understandWithClaude } from './claude.js';
import { answer, words, esc, rtlSafe } from './answers.js';
import { incomingDoc, attachTargets, attachWrites, recordName, docRequest, dwords, DOC_TOOLS } from './documents.js';
import { invoicePdf, deliveryPdf } from './docs.js';
import { briefFacts, plainBrief, aiBrief, renderBrief } from './brief.js';

const MAX_VOICE_SECONDS = 180;
const CONFIRM_MINUTES = 30; // a card can be confirmed, and a saved record undone, for this long
const BUSY = new Set([408, 429, 500, 502, 503, 504, 529]);
export const providerOf = env => String(env.AI_PROVIDER || (env.ANTHROPIC_API_KEY ? 'claude' : 'gemini')).toLowerCase();
const understandAny = (env, S, input) => providerOf(env) === 'gemini' ? geminiUnderstand(env, S, input) : understandWithClaude(env, S, input);
const BOT_VERSION = '2026-12-06 · 22';

async function tg(env, method, body){
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/${method}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body || {})});
  return r.json().catch(() => ({ok: false}));
}
const send = (env, chat, text, extra = {}) => tg(env, 'sendMessage', {chat_id: chat, text: rtlSafe(text).slice(0, 4000), parse_mode: 'HTML', link_preview_options: {is_disabled: true}, ...extra});

const HELP = {
  ar: `أهلا 👋 أنا مساعد المحل. ابعتلي رسالة صوتية أو اكتبلي، مثلاً:
• «قدّيش بعنا اليوم؟» أو «قدّيش ربحنا هالشهر؟»
• «قدّيش باقي برادات LG؟»
• «قدّيش عليه محمد؟» أو «مين عليه مصاري؟»
• «شو في مصاري بالصندوق؟»
• «شو في بضاعة ناطرة تسليم؟» أو «شو قرّب يخلص؟»
وفيك تسجّل:
• «بعت برادين سامسونغ لمحمد، كل واحد بتلات ملايين، دفع مليونين والباقي دين»
• «دفعت 150 ألف نقل من الصندوق»
• «كريم دفع 500 ألف على أورانج موني»
• «كريم أخد البرّاد اللي كان ناطر»
• «اشتريت 10 حنفيات من Sharp market بـ 55 ألف، دفعت نصّن»
• «دفعت لـ Sharp market 2 مليون» أو «حطّيت 10 مليون من الصندوق بالبنك»
• «صرّفت 500 دولار بـ 8700» أو «وصل الكونتينر MSKU»
• «زيد منتج جديد: مكيّف Hisense بـ 4 ملايين ونص، عنّا 3» أو «غيّر سعر Frigo LG لـ 3 ملايين»
• «عدّيت الحنفيات، في 40» أو «انكسر برّاد Samsung»
📊 «تقرير اليوم بالتفصيل»: كل فاتورة وربحها والبنود اللي لازم تتشيّك.
☀️ كل يوم الساعة 17:30 (توقيت كوناكري) بيوصلك ملخّص اليوم والأسبوع والشهر مع اقتراحات. بأي وقت: /brief أو «شو رأيك بالشغل؟»
📎 ابعت صورة أو PDF (وصل، facture مورّد…) وبحطّها على الـ facture أو الشراء. «ابعتلي facture كريم» أو «bon de livraison كريم» بيوصلك PDF تبعتو عالواتساب.
قبل ما سجّل شي بفرجيك ياه وبتكبس ✅. بدك تغيّر شي قبل ✅؟ قلّي، مثلاً «خلّي السعر 4 مليون» أو «الغيها».`,
  fr: `Bonjour 👋 Je suis l’assistant de la boutique. Envoyez-moi un message vocal ou écrit, par exemple :
• « Combien on a vendu aujourd’hui ? » ou « Quel bénéfice ce mois-ci ? »
• « Combien il reste de frigos LG ? »
• « Combien doit Mamadou ? » ou « Qui nous doit de l’argent ? »
• « Combien il y a dans la caisse ? »
• « Qu’est-ce qui reste à livrer ? » ou « Quel stock est bas ? »
Et vous pouvez enregistrer :
• « J’ai vendu 2 frigos Samsung à Mamadou, 3 millions chacun, il a payé 2 millions »
• « Dépense : transport 150 000 depuis la caisse »
• « Karim a payé 500 000 sur Orange Money »
• « Karim a récupéré le frigo qui attendait »
• « J’ai acheté 10 robinets chez Sharp market à 55 000, payé la moitié »
• « J’ai payé 2 millions à Sharp market » ou « 10 millions de la caisse à la banque »
• « J’ai changé 500 dollars à 8 700 » ou « Le conteneur MSKU est arrivé »
• « Nouveau produit : climatiseur Hisense à 4,5 millions, on en a 3 » ou « Le frigo LG passe à 3 millions »
• « J’ai compté les robinets, il y en a 40 » ou « Un frigo Samsung est cassé »
📊 « Le rapport du jour en détail » : chaque facture, son bénéfice et les lignes à vérifier.
☀️ Chaque jour à 17 h 30 (heure de Conakry), le point du jour, de la semaine et du mois, avec des actions. À tout moment : /brief
📎 Envoyez une photo ou un PDF (reçu, facture fournisseur…) : je le range avec la facture ou l’achat. « Envoie-moi la facture de Karim » ou « le bon de livraison » : vous recevez le PDF à transférer sur WhatsApp.
Avant d’enregistrer, je vous montre tout et vous appuyez sur ✅. Une correction avant ✅ ? Dites-la, par ex. « mets le prix à 4 millions » ou « annule ».`
};
const LOCKED = '🔒 هيدا البوت خاص بالمحل. ابعت /start مع رمز الدخول.\n🔒 Bot privé. Envoyez /start suivi du code d’accès.';

const allowedEnv = env => String(env.ALLOWED_USERS || '').split(/[\s,]+/).filter(Boolean);
const isUser = (cols, env, uid) => { const u = (((cols.config || {}).bot || {}).users || {})[uid]; return (u && !u.removed) || allowedEnv(env).includes(uid); };

function toB64(buf){
  const bytes = new Uint8Array(buf); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function downloadVoice(env, fileId){
  const f = await tg(env, 'getFile', {file_id: fileId});
  if (!f.ok || !f.result || !f.result.file_path) throw new Error('getFile failed');
  const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_TOKEN}/${f.result.file_path}`);
  if (!r.ok) throw new Error('voice download failed ' + r.status);
  return toB64(await r.arrayBuffer());
}

async function downloadBytes(env, fileId){
  const f = await tg(env, 'getFile', {file_id: fileId});
  if (!f.ok || !f.result || !f.result.file_path) throw new Error('getFile failed');
  const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_TOKEN}/${f.result.file_path}`);
  if (!r.ok) throw new Error('file download failed ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}
// A file into the chat: photos as photos, everything else (PDF) as a document he can forward on WhatsApp.
async function sendFile(env, chat, bytes, name, type, caption, extra = {}){
  const photo = /^image\/(jpeg|png|webp)$/.test(type || '');
  const form = new FormData();
  form.append('chat_id', String(chat));
  form.append(photo ? 'photo' : 'document', new Blob([bytes], {type: type || 'application/pdf'}), name);
  if (caption){ form.append('caption', rtlSafe(caption).slice(0, 1000)); form.append('parse_mode', 'HTML'); }
  if (extra.reply_parameters) form.append('reply_parameters', JSON.stringify(extra.reply_parameters));
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/${photo ? 'sendPhoto' : 'sendDocument'}`, {method: 'POST', body: form});
  return r.json().catch(() => ({ok: false}));
}
// What he asked for: the invoice PDF, the latest delivery note PDF, or the documents kept with a record.
async function sendRequested(env, chat, req, ctx, lang, extra = {}){
  const {S, D, core} = ctx, t = dwords(lang);
  if (req.type === 'invoice' || req.type === 'delivery'){
    const s = D.sales.find(x => x.id === req.id);
    if (!s) return send(env, chat, t.noInvoice(''), extra);
    if (req.type === 'delivery'){
      const dl = req.did ? s.dlv.find(x => x.id === req.did) : s.dlv[s.dlv.length - 1];
      if (!dl) return send(env, chat, t.noDelivery(s.series + '-' + s.no), extra);
      const f = deliveryPdf(S, D, s, dl);
      return sendFile(env, chat, f.bytes, f.name, 'application/pdf', `${t.sentDelivery(esc(f.name.replace(/^Bon de livraison |\.pdf$/g, '')))} · ${esc(core.custName(s))}`, extra);
    }
    const f = invoicePdf(S, D, s), rem = Math.max(0, D.invRemain[s.id] || 0);
    return sendFile(env, chat, f.bytes, f.name, 'application/pdf', `${t.sentInvoice(esc(f.name.replace(/^Facture |\.pdf$/g, '')))} · ${esc(core.custName(s))} · ${Math.round(s.total).toLocaleString('en-US').replace(/,/g, ' ')} GNF${rem > 0.5 ? ` · reste ${Math.round(rem).toLocaleString('en-US').replace(/,/g, ' ')}` : ''}`, extra);
  }
  const rec = (S[req.col] || {})[req.id], live = Object.entries((rec && rec.files) || {}).filter(([, f]) => f && !f.removed).sort((a, b) => String(a[1].at || '').localeCompare(String(b[1].at || '')));
  const what = recordName(S, D, core, req.col, req.id, lang);
  if (!live.length) return send(env, chat, t.noFiles(esc(what)), extra);
  for (const [fid, f] of live.slice(0, 10)){
    const parts = await Promise.all(Array.from({length: f.parts || 1}, (_, i) => getDoc(env, 'files', `${fid}-${i}`)));
    if (parts.some(p => !p || !p.data.data)) { await send(env, chat, `⚠️ ${esc(f.name)}`); continue; }
    const bin = atob(parts.map(p => p.data.data).join('')), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    await sendFile(env, chat, bytes, f.name, f.type, `📎 ${esc(what)}`);
  }
}

// A photo or PDF he sent: onto the card waiting for ✅, or onto the sale or purchase he picks.
async function handleDoc(env, chat, uid, msg, doc, cols, origin){
  const replyTo = {reply_parameters: {message_id: msg.message_id, allow_sending_without_reply: true}};
  // he speaks Arabic; a caption that is a French sentence (3 words or more, no Arabic) gets French
  const cap = String(msg.caption || ''), lang = !/[\u0600-\u06FF]/.test(cap) && cap.trim().split(/\s+/).length >= 3 ? 'fr' : 'ar', t = dwords(lang);
  if (doc.error) return send(env, chat, t[doc.error], replyTo);
  const waiting = await waitingCard(env, uid).catch(() => null);
  if (waiting && waiting.data.status === 'pending' && ['sale', 'purchase'].includes(waiting.data.kind)){
    const files = [...(waiting.data.files || []), doc].slice(0, 8), w = rwords(waiting.data.lang);
    const text = String(waiting.data.text || '').replace(/\n📎 [^\n]*$/, '') + '\n' + dwords(waiting.data.lang).cardLine(files.length);
    await commit(env, [{col: 'botdrafts', id: waiting.id, data: {files, text}, paths: [['files'], ['text']], ifUpdateTime: waiting.updateTime}]);
    await tg(env, 'editMessageText', {chat_id: waiting.chat, message_id: waiting.message, text: rtlSafe(text).slice(0, 4000), parse_mode: 'HTML', link_preview_options: {is_disabled: true}, reply_markup: {inline_keyboard: confirmButtons(waiting.id, w)}});
    return send(env, chat, dwords(waiting.data.lang).onCard(files.length), replyTo);
  }
  const S = asState(cols), core = makeCore(S), D = core.derive();
  const options = attachTargets(S, D, core, msg.caption, aliasesOf(cols), lang);
  if (!options.length) return send(env, chat, t.nothingToAttach, replyTo);
  await ensureButtons(env, origin);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8), ask = {kind: 'attach', query: '', title: t.attachTo, options};
  await commit(env, [{col: 'botdrafts', id, data: {chat, uid, fn: 'attach', args: {file: doc, lang}, lang, status: 'choosing', ask, text: t.attachTo, createdAt: new Date().toISOString()}, mustNotExist: true}]);
  return send(env, chat, t.attachTo, {...replyTo, reply_markup: {inline_keyboard: choiceButtons(id, ask, lang)}});
}

const LEAVE = {
  ask: 'بدّك تشيل وصولك للبوت؟ ما بقى فيك تسأل أو تسجّل، وما بيوصلك الملخّص اليومي. بترجع بس بكود الربط.\nRetirer votre accès au bot ? Vous pourrez revenir avec le code.',
  yes: '✅ إيه، شيلني', no: 'لا، خلّيني', done: '✅ انشال وصولك للبوت. للرجعة: <code>/start CODE</code>\nAccès retiré.', kept: 'تمام، وصولك باقي.',
  envStill: '⚠️ انشال من القائمة، بس رقمك مكتوب كمان بإعداد ALLOWED_USERS بـ Cloudflare، لازم ينشال من هونيك.'
};

// The daily brief: the business developer's view of the day, week and month, with actions (AI), or the plain facts.
async function makeBrief(env, cols){
  const S = asState(cols), core = makeCore(S), D = core.derive(), f = briefFacts(S, D, core, todayStr());
  const errs = [];
  let w = null;
  try { w = await aiBrief(env, f, e => errs.push(e)); } catch (e){ errs.push(e.message); }
  if (errs.length) await mergeDoc(env, 'config', 'bot', {lastBriefError: {at: new Date().toISOString(), message: errs.join(' | ').slice(0, 500)}}, [['lastBriefError']]).catch(() => {});
  return w ? renderBrief(f, w, 'ar') : plainBrief(f, 'ar');
}
// 17:30 in Conakry (GMT, the Worker's clock): to everyone who has access, once a day
export async function sendBriefs(env){
  const cols = await loadRecords(env, {force: true}), bot = (cols.config || {}).bot || {}, today = todayStr();
  if (bot.briefSent === today) return 'already sent';
  const people = [...new Set([...Object.entries(bot.users || {}).filter(([, u]) => u && !u.removed && u.brief !== false).map(([k]) => k), ...allowedEnv(env)])];
  if (!people.length) return 'nobody';
  await mergeDoc(env, 'config', 'bot', {briefSent: today}, [['briefSent']]);
  const text = await makeBrief(env, cols);
  for (const uid of people) await send(env, uid, text).catch(e => console.error(e));
  return `sent to ${people.length}`;
}

export async function handle(update, env, origin = ''){
  if (update.callback_query) return handleButton(update.callback_query, env);
  const msg = update.message;
  if (!msg || !msg.chat || msg.chat.type !== 'private' || !msg.from) return;
  const chat = msg.chat.id, uid = String(msg.from.id), text = String(msg.text || msg.caption || '').trim();
  let cols = await loadRecords(env);

  // Getting access: "/start CODE" once per person.
  if (/^\/start\b/i.test(text) || /^\/pair\b/i.test(text)){
    if (isUser(cols, env, uid)) return send(env, chat, HELP.ar + '\n\n' + HELP.fr);
    const code = text.split(/\s+/)[1] || '';
    if (!env.PAIR_CODE || code !== env.PAIR_CODE) return send(env, chat, LOCKED);
    await mergeDoc(env, 'config', 'bot', {users: {[uid]: {name: [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' '), username: msg.from.username || '', at: new Date().toISOString()}}}, [['users', uid]]);
    return send(env, chat, '✅ ' + HELP.ar + '\n\n' + HELP.fr);
  }
  if (!isUser(cols, env, uid)) return send(env, chat, LOCKED);
  if (/^\/help\b/i.test(text)) return send(env, chat, HELP.ar + '\n\n' + HELP.fr);
  if (/^\/leave\b/i.test(text)){ await ensureButtons(env, origin); return send(env, chat, LEAVE.ask, {reply_markup: {inline_keyboard: [[{text: LEAVE.yes, callback_data: 'leave:yes'}, {text: LEAVE.no, callback_data: 'leave:no'}]]}}); }
  if (/^\/brief\b/i.test(text)){ tg(env, 'sendChatAction', {chat_id: chat, action: 'typing'}); return send(env, chat, await makeBrief(env, cols)); }
  const doc = incomingDoc(msg);
  if (doc) return handleDoc(env, chat, uid, msg, doc, cols, origin);

  const media = msg.voice || msg.audio || (msg.document && /^audio\//.test(msg.document.mime_type || '') ? msg.document : null);
  if (!media && !text) return send(env, chat, HELP.ar);
  if (media && (media.duration || 0) > MAX_VOICE_SECONDS) return send(env, chat, '⏱️ الرسالة طويلة كتير، ابعت سؤال واحد أقصر (أقل من 3 دقايق).\nMessage trop long : une question à la fois, moins de 3 minutes.');
  tg(env, 'sendChatAction', {chat_id: chat, action: 'typing'});

  let audio = null;
  if (media){
    try { audio = {data: await downloadVoice(env, media.file_id), mime: media.mime_type || 'audio/ogg'}; }
    catch (e){ console.error(e); return send(env, chat, '⚠️ ما قدرت إفتح الرسالة الصوتية، جرّب مرة تانية.\nImpossible de lire le message vocal, réessayez.'); }
  }
  const S = asState(cols), core = makeCore(S), D = core.derive();
  const waiting = await waitingCard(env, uid).catch(e => { console.error(e); return null; });
  let r;
  try { r = await understandAny(env, S, {audio, text: audio ? null : text, waiting: waiting && {fn: waiting.data.fn, args: waiting.data.args}}); }
  catch (e){
    console.error(e);
    const who = e.who === 'openai' ? 'OpenAI' : e.who === 'claude' ? 'Claude' : providerOf(env) === 'gemini' ? 'Google' : 'network', code = `${who} ${e.status || ''}`.trim();
    if (BUSY.has(e.status) && !/quota|billing|credit/i.test(e.message)) return send(env, chat, `⏳ خدمة الذكاء الاصطناعي مشغولة هلّق، جرّب بعد دقيقة.\nLe service d’IA est occupé, réessayez dans une minute. (${code})`);
    await mergeDoc(env, 'config', 'bot', {lastError: {at: new Date().toISOString(), message: String(e.message || e).slice(0, 400)}}, [['lastError']]).catch(() => {});
    return send(env, chat, `⚠️ ما قدرت إفهم هالرسالة، خبّر سمير.\nJe n’ai pas pu traiter ce message, prévenez Samer. (${code})`);
  }
  const heard = audio && r.args && r.args.heard ? `🎙️ <i>${esc(r.args.heard)}</i>\n\n` : '';
  const replyTo = {reply_parameters: {message_id: msg.message_id, allow_sending_without_reply: true}};
  if (r.name === 'business_brief'){ tg(env, 'sendChatAction', {chat_id: chat, action: 'typing'}); return send(env, chat, (heard ? heard : '') + await makeBrief(env, cols)); }
  if (DOC_TOOLS.includes(r.name)){
    const ctx = {S, D, core, aliases: aliasesOf(cols)}, dr = docRequest(r.name, r.args || {}, ctx);
    if (dr.text) return send(env, chat, heard + dr.text, replyTo);
    if (dr.ask){
      await ensureButtons(env, origin);
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await commit(env, [{col: 'botdrafts', id, data: {chat, uid, fn: r.name, args: r.args || {}, heard, lang: dr.lang, status: 'choosing', ask: dr.ask, text: heard + dr.ask.title, createdAt: new Date().toISOString()}, mustNotExist: true}]);
      return send(env, chat, heard + dr.ask.title, {...replyTo, reply_markup: {inline_keyboard: choiceButtons(id, dr.ask, dr.lang)}});
    }
    if (heard) await send(env, chat, heard.trim(), replyTo);
    tg(env, 'sendChatAction', {chat_id: chat, action: 'upload_document'});
    return sendRequested(env, chat, dr.send, ctx, dr.lang, replyTo);
  }
  if (r.name === 'cancel_card'){
    const w = rwords((r.args && r.args.lang) || (waiting && waiting.data.lang) || 'ar');
    if (!waiting) return send(env, chat, heard + w.nothingWaiting, replyTo);
    return send(env, chat, heard + (await closeCard(env, waiting, 'cancelled', w.cancelled) ? w.cancelled : w.already), replyTo);
  }
  if (RECORDS.includes(r.name)){
    const args = r.args || {}, d = makeDraft(r.name, args, {S, D, core, today: todayStr(), aliases: aliasesOf(cols)});
    // a correction to the waiting card: the old card is closed once the new one is ready (a failed one leaves it as it was)
    const replaces = waiting && args.edits_card ? waiting : null;
    if (!d || (!d.ok && !d.ask)) return send(env, chat, heard + (d ? d.text : answer('unclear', args, {S, D, core, today: todayStr()})), replyTo);
    // Keep the draft until he taps; nothing touches the shop's records before ✅.
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const keepFiles = replaces && Array.isArray(replaces.data.files) && replaces.data.files.length && ['sale', 'purchase'].includes(d.kind) ? replaces.data.files : null;
    if (keepFiles && d.text) d.text += '\n' + dwords(d.lang).cardLine(keepFiles.length);
    const base = {chat, uid, fn: r.name, args, heard, lang: d.lang, createdAt: new Date().toISOString(), ...(keepFiles ? {files: keepFiles} : {})};
    await ensureButtons(env, origin);
    if (d.ask){
      await commit(env, [{col: 'botdrafts', id, data: {...base, status: 'choosing', ask: d.ask, text: heard + d.ask.title}, mustNotExist: true}]);
      if (replaces) await closeCard(env, replaces, 'replaced', rwords(d.lang).replaced);
      return openCard(env, uid, id, await send(env, chat, heard + d.ask.title, {...replyTo, reply_markup: {inline_keyboard: choiceButtons(id, d.ask, d.lang)}}));
    }
    const card = heard + d.text, w = rwords(d.lang);
    await commit(env, [{col: 'botdrafts', id, data: {...base, kind: d.kind, plan: d.plan, text: card, status: 'pending'}, mustNotExist: true}]);
    if (replaces) await closeCard(env, replaces, 'replaced', w.replaced);
    return openCard(env, uid, id, await send(env, chat, card, {...replyTo, reply_markup: {inline_keyboard: confirmButtons(id, w)}}));
  }
  return send(env, chat, heard + answer(r.name, r.args || {}, {S, D, core, today: todayStr()}), replyTo);
}

// The card waiting for his ✅: a pointer per person (botdrafts/open_<uid>) to the last card the bot sent him.
async function openCard(env, uid, id, res){
  const mid = res && res.result && res.result.message_id;
  if (mid) await commit(env, [{col: 'botdrafts', id: 'open_' + uid, data: {draft: id, chat: res.result.chat.id, message: mid, at: new Date().toISOString()}}]).catch(e => console.error(e));
  return res;
}
async function waitingCard(env, uid){
  const ptr = await getDoc(env, 'botdrafts', 'open_' + uid);
  if (!ptr || !ptr.data.draft || (Date.now() - Date.parse(ptr.data.at || 0)) / 60000 > CONFIRM_MINUTES) return null;
  const draft = await getDoc(env, 'botdrafts', ptr.data.draft);
  if (!draft || !['pending', 'choosing'].includes(draft.data.status) || draft.data.uid !== uid) return null;
  return {id: ptr.data.draft, chat: ptr.data.chat, message: ptr.data.message, data: draft.data, updateTime: draft.updateTime};
}
async function closeCard(env, c, status, note){
  try { await commit(env, [{col: 'botdrafts', id: c.id, data: {status, doneAt: new Date().toISOString()}, paths: [['status'], ['doneAt']], ifUpdateTime: c.updateTime}]);
  await tg(env, 'editMessageText', {chat_id: c.chat, message_id: c.message, text: rtlSafe(`${c.data.text || ''}\n\n${note}`).slice(0, 4000), parse_mode: 'HTML', link_preview_options: {is_disabled: true}, reply_markup: {inline_keyboard: []}});
    return true;
  } catch (e){ console.error(e); return false; } // tapped meanwhile: leave it as it is
}

const aliasesOf = cols => ((((cols || {}).config || {}).bot || {}).aliases) || {};
const confirmButtons = (id, w) => [[{text: w.save, callback_data: 'ok:' + id}, {text: w.cancel, callback_data: 'no:' + id}]];
const choiceButtons = (id, a, lang) => [...a.options.slice(0, 7).map((o, i) => [{text: rtlSafe(String(o.label).slice(0, 60)), callback_data: `pk:${id}:${i}`}]), [{text: rwords(lang).cancel, callback_data: 'no:' + id}]];

// Telegram only sends button taps if the webhook asks for them; older setups asked for messages only.
let BUTTONS_OK = false;
async function ensureButtons(env, origin){
  if (BUTTONS_OK) return;
  const info = await tg(env, 'getWebhookInfo');
  const r = (info && info.result) || {};
  if (r.url && !(r.allowed_updates || []).includes('callback_query')) await tg(env, 'setWebhook', {url: r.url || `${origin}/telegram`, secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message', 'callback_query']});
  BUTTONS_OK = true;
}

// ✅ / ❌ / ↩️ on a card.
export async function handleButton(cb, env){
  const answerCb = text => tg(env, 'answerCallbackQuery', {callback_query_id: cb.id, ...(text ? {text: rtlSafe(text).replace(/<[^>]*>/g, ''), show_alert: false} : {})});
  const uid = String((cb.from || {}).id || ''), [action, id, pick] = String(cb.data || '').split(':');
  const msg = cb.message || {}, chat = msg.chat && msg.chat.id;
  let cols = await loadRecords(env);
  if (!isUser(cols, env, uid)) return answerCb(rwords('ar').notYours);
  // /leave: the person removes their own access (they can pair again later with the code)
  if (action === 'leave'){
    const editMsg = text => tg(env, 'editMessageText', {chat_id: chat, message_id: msg.message_id, text, parse_mode: 'HTML', reply_markup: {inline_keyboard: []}});
    if (id !== 'yes'){ await editMsg(LEAVE.kept); return answerCb(); }
    await mergeDoc(env, 'config', 'bot', {users: {[uid]: {removed: true, removedAt: new Date().toISOString()}}}, [['users', uid, 'removed'], ['users', uid, 'removedAt']]);
    resetMirror();
    await editMsg(allowedEnv(env).includes(uid) ? LEAVE.envStill : LEAVE.done);
    return answerCb();
  }
  const draft = id ? await getDoc(env, 'botdrafts', id) : null;
  if (!draft) return answerCb(rwords('ar').expired);
  const d = draft.data, w = rwords(d.lang), by = 'telegram:' + uid;
  if (d.uid !== uid) return answerCb(w.notYours);
  const edit = (text, buttons) => tg(env, 'editMessageText', {chat_id: chat, message_id: msg.message_id, text: rtlSafe(text).slice(0, 4000), parse_mode: 'HTML', link_preview_options: {is_disabled: true}, reply_markup: {inline_keyboard: buttons || []}});
  const ageMin = iso => (Date.now() - Date.parse(iso || 0)) / 60000;
  const mark = (data) => ({col: 'botdrafts', id, data, paths: Object.keys(data).map(k => [k]), ifUpdateTime: draft.updateTime});
  try {
    if (action === 'no'){
      if (d.status !== 'pending' && d.status !== 'choosing') return answerCb(w.already);
      await commit(env, [mark({status: 'cancelled', doneAt: new Date().toISOString()})]);
      await edit(`${d.text}\n\n${w.cancelled}`);
      return answerCb();
    }
    if (action === 'pk'){
      // he tapped a product, customer or invoice: remember his word for next time, then make the draft again
      if (d.status !== 'choosing') return answerCb(w.already);
      if (ageMin(d.createdAt) > CONFIRM_MINUTES){ await edit(`${d.text}\n\n${w.expired}`); return answerCb(w.expired); }
      const opt = (d.ask && d.ask.options || [])[+pick];
      if (!opt) return answerCb();
      if (d.fn === 'attach'){
        const [col, rid] = String(opt.set.target || '').split(':'), t = dwords(d.lang), S = asState(cols), core = makeCore(S), D = core.derive();
        if (!(S[col] || {})[rid]) return answerCb(w.expired);
        const bytes = await downloadBytes(env, d.args.file.file_id);
        const aw = attachWrites(col, rid, [{bytes, name: d.args.file.name, type: d.args.file.type}], by), what = recordName(S, D, core, col, rid, d.lang);
        await commit(env, [...aw.writes, mark({status: 'saved', savedAt: new Date().toISOString(), undo: aw.undo, label: what, text: t.attached(esc(what), 1)})]);
        await edit(t.attached(esc(what), 1), [[{text: w.undo, callback_data: 'u:' + id}]]);
        return answerCb();
      }
      if (DOC_TOOLS.includes(d.fn)){
        const S = asState(cols), core = makeCore(S), D = core.derive(), args = applyChoice(d.args, opt.set);
        const dr = docRequest(d.fn, args, {S, D, core, aliases: aliasesOf(cols)});
        await commit(env, [mark({status: 'done', doneAt: new Date().toISOString()})]);
        await edit(`${d.text}\n✓ ${esc(opt.label)}`);
        answerCb();
        if (dr.send) await sendRequested(env, chat, dr.send, {S, D, core}, d.lang);
        else if (dr.text) await send(env, chat, dr.text);
        return;
      }
      const args = applyChoice(d.args, opt.set), key = keyOf(d.ask.query), learn = [];
      const group = opt.set.product_id ? 'products' : opt.set.customer_id ? 'customers' : opt.set.supplier_id ? 'suppliers' : '';
      if (key && key.length <= 80 && group && hasOwnWords(asState(cols), d.ask.query, group)){
        learn.push({col: 'config', id: 'bot', data: {aliases: {[group]: {[key]: opt.set.product_id || opt.set.customer_id || opt.set.supplier_id}}}, paths: [['aliases', group, key]]});
      }
      const S = asState(cols), core = makeCore(S), D = core.derive();
      const aliases = aliasesOf(cols);
      const nd = makeDraft(d.fn, args, {S, D, core, today: todayStr(), aliases});
      if (nd && nd.ask){
        await commit(env, [...learn, mark({args, ask: nd.ask, text: (d.heard || '') + nd.ask.title})]);
        await edit((d.heard || '') + nd.ask.title, choiceButtons(id, nd.ask, d.lang));
        return answerCb();
      }
      if (!nd || !nd.ok){
        await commit(env, [...learn, mark({args, status: 'failed', doneAt: new Date().toISOString()})]);
        await edit((d.heard || '') + (nd ? nd.text : w.expired));
        return answerCb();
      }
      const card = (d.heard || '') + nd.text;
      await commit(env, [...learn, mark({args, status: 'pending', kind: nd.kind, plan: nd.plan, text: card})]);
      await edit(card, confirmButtons(id, w));
      return answerCb();
    }
    if (action === 'ok'){
      if (d.status !== 'pending') return answerCb(w.already);
      if (ageMin(d.createdAt) > CONFIRM_MINUTES){ await edit(`${d.text}\n\n${w.expired}`); return answerCb(w.expired); }
      // build from the newest records: stock, balances and the next invoice number as they are now
      cols = await loadRecords(env, {force: true});
      const S = asState(cols), core = makeCore(S), D = core.derive();
      let built;
      try { built = buildWrites(d.kind, d.plan, {S, D, core, cols, today: todayStr()}, by); }
      catch (e){ await edit(`${d.text}\n\n⚠️ ${esc(e.message)}`); await commit(env, [mark({status: 'failed', doneAt: new Date().toISOString()})]).catch(() => {}); return answerCb(); }
      let fileNote = '';
      if (Array.isArray(d.files) && d.files.length && built.target){
        try {
          const got = [];
          for (const f of d.files) got.push({bytes: await downloadBytes(env, f.file_id), name: f.name, type: f.type});
          const aw = attachWrites(built.target.col, built.target.id, got, by), rec = built.writes.find(x => x.col === built.target.col && x.id === built.target.id && !x.paths);
          rec.data.files = aw.writes.at(-1).data.files;
          built.writes.push(...aw.writes.slice(0, -1));
        } catch (e){ console.error(e); fileNote = '\n' + dwords(d.lang).saveFailed; }
      }
      await commit(env, [...built.writes, mark({status: 'saved', savedAt: new Date().toISOString(), label: built.label, undo: built.undo})]);
      await edit(`${d.text}\n\n${w.saved(built.label)}${fileNote}`, [[{text: w.undo, callback_data: 'u:' + id}]]);
      return answerCb(w.saved(built.label).replace(/<[^>]+>/g, ''));
    }
    if (action === 'u'){
      if (d.status !== 'saved') return answerCb(d.status === 'undone' ? w.undone(d.label) : w.already);
      if (ageMin(d.savedAt) > CONFIRM_MINUTES){ await edit(`${d.text}\n\n${w.saved(d.label)}`); return answerCb(w.tooLate); }
      await commit(env, [...undoWrites(d.undo || [], by), mark({status: 'undone', undoneAt: new Date().toISOString()})]);
      await edit(d.fn === 'attach' ? `${d.text}\n\n${dwords(d.lang).removed}` : `${d.text}\n\n${w.undone(d.label)}`);
      return answerCb();
    }
    return answerCb();
  } catch (e){
    if (e instanceof Conflict) return answerCb(w.already); // a second tap on the same button
    throw e;
  }
}

// A message that fails gets a short error reply, and the error is kept in config/bot.lastError for /setup.
async function reportError(env, update, e){
  const text = String((e && e.message) || e || 'unknown error').slice(0, 400);
  console.error('message failed', (e && e.stack) || e);
  const m = update && (update.message || (update.callback_query && update.callback_query.message));
  const chat = m && m.chat && m.chat.id;
  if (chat) await send(env, chat, '⚠️ صار في خطأ / Erreur : ' + esc(text)).catch(() => {});
  await mergeDoc(env, 'config', 'bot', {lastError: {at: new Date().toISOString(), message: text}}, [['lastError']]).catch(() => {});
}

// /setup?key=WEBHOOK_SECRET: points Telegram at this worker and checks every connection.
async function setup(url, env){
  const checks = {version: BOT_VERSION};
  const provider = providerOf(env);
  checks.ai_provider = provider === 'gemini' ? 'Google Gemini' : 'OpenAI (voice to text) + Claude (understanding)';
  const need = ['TELEGRAM_TOKEN', 'WEBHOOK_SECRET', 'PAIR_CODE', 'FIREBASE_SERVICE_ACCOUNT', ...(provider === 'gemini' ? ['GEMINI_API_KEY'] : ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY'])];
  checks.secrets = Object.fromEntries(need.map(k => [k, env[k] ? 'set' : 'MISSING']));
  const info = await tg(env, 'getWebhookInfo').catch(() => null);
  try { const me = await tg(env, 'getMe'); checks.telegram = me.ok ? `ok: @${me.result.username}` : 'token refused: ' + (me.description || ''); } catch (e){ checks.telegram = 'error: ' + e.message; }
  try {
    const hook = await tg(env, 'setWebhook', {url: `${url.origin}/telegram`, secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true});
    checks.webhook = hook.ok ? 'ok' : 'failed: ' + (hook.description || '');
    await tg(env, 'setMyCommands', {commands: [{command: 'help', description: 'شو فيني إسأل / Aide'}]});
  } catch (e){ checks.webhook = 'error: ' + e.message; }
  // What Telegram saw when it last tried to deliver a message here (read before setWebhook clears it).
  if (info && info.ok){ const i = info.result || {}; checks.telegram_delivery = {waiting_messages: i.pending_update_count || 0, last_error: i.last_error_message ? `${new Date(i.last_error_date * 1000).toISOString()}: ${i.last_error_message}` : 'none'}; }
  try {
    const c = await loadRecords(env, {force: true}), bot = (c.config || {}).bot || {};
    checks.firestore = `ok: ${Object.values(c.products || {}).filter(x => x && !x.deleted).length} products, ${Object.values(c.sales || {}).filter(x => x && !x.deleted).length} sales, ${Object.keys(bot.users || {}).length} people with access`;
    if (bot.lastError) checks.last_bot_error = `${bot.lastError.at}: ${bot.lastError.message}`;
    if (bot.lastBriefError) checks.last_brief_error = `${bot.lastBriefError.at}: ${bot.lastBriefError.message}`;
  } catch (e){ checks.firestore = 'error: ' + e.message; }
  try { const r = await understandAny(env, {settings: {}, products: {}, customers: {}, suppliers: {}, accounts: {}}, {text: 'قدّيش بعنا اليوم؟'}); checks.understanding = `ok: ${r.model} understood "${r.name}"`; }
  catch (e){ checks.understanding = 'error: ' + e.message; }
  if (provider !== 'gemini'){
    // checks the OpenAI key without spending anything
    try {
      const res = await fetch('https://api.openai.com/v1/models', {headers: {authorization: 'Bearer ' + env.OPENAI_API_KEY}});
      const j = await res.json().catch(() => null);
      const ids = new Set(((j && j.data) || []).map(m => m.id));
      checks.voice = res.ok ? `ok: OpenAI key accepted${ids.size ? ` (${['gpt-transcribe', 'gpt-4o-transcribe', 'whisper-1'].filter(m => ids.has(m)).join(', ') || 'no transcription model listed'})` : ''}` : `error: OpenAI ${res.status} ${(j && j.error && (j.error.code || j.error.message)) || ''}`;
    } catch (e){ checks.voice = 'error: ' + e.message; }
  }
  return new Response(JSON.stringify(checks, null, 2), {headers: {'content-type': 'application/json; charset=utf-8'}});
}

export default {
  async scheduled(event, env, ctx){ ctx.waitUntil(sendBriefs(env).catch(e => reportError(env, {}, e))); },
  async fetch(request, env, ctx){
    const url = new URL(request.url);
    if (url.pathname === '/telegram' && request.method === 'POST'){
      if (!env.WEBHOOK_SECRET || request.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('forbidden', {status: 403});
      const update = await request.json().catch(() => null);
      // Answer Telegram at once; the reply is sent from the background so slow audio never causes repeats.
      if (update) ctx.waitUntil(handle(update, env, url.origin).catch(e => reportError(env, update, e)));
      return new Response('ok');
    }
    if (url.pathname === '/setup'){
      if (!env.WEBHOOK_SECRET || url.searchParams.get('key') !== env.WEBHOOK_SECRET) return new Response('Add ?key=<WEBHOOK_SECRET> to the address.', {status: 403});
      return setup(url, env);
    }
    return new Response(`Shop ERP bot is running. Version ${BOT_VERSION}.`, {headers: {'content-type': 'text/plain; charset=utf-8'}});
  }
};
export { words };
