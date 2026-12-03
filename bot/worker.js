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
import { loadRecords, asState, mergeDoc } from './firestore.js';
import { understand as geminiUnderstand } from './gemini.js';
import { understandWithClaude } from './claude.js';
import { answer, words, esc } from './answers.js';

const MAX_VOICE_SECONDS = 180;
const BUSY = new Set([408, 429, 500, 502, 503, 504, 529]);
export const providerOf = env => String(env.AI_PROVIDER || (env.ANTHROPIC_API_KEY ? 'claude' : 'gemini')).toLowerCase();
const understandAny = (env, S, input) => providerOf(env) === 'gemini' ? geminiUnderstand(env, S, input) : understandWithClaude(env, S, input);
const BOT_VERSION = '2026-12-03 · 4';

async function tg(env, method, body){
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/${method}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body || {})});
  return r.json().catch(() => ({ok: false}));
}
const send = (env, chat, text, extra = {}) => tg(env, 'sendMessage', {chat_id: chat, text: String(text).slice(0, 4000), parse_mode: 'HTML', link_preview_options: {is_disabled: true}, ...extra});

const HELP = {
  ar: `أهلا 👋 أنا مساعد المحل. ابعتلي رسالة صوتية أو اكتبلي، مثلاً:
• «قدّيش بعنا اليوم؟» أو «قدّيش ربحنا هالشهر؟»
• «قدّيش باقي برادات LG؟»
• «قدّيش عليه محمد؟» أو «مين عليه مصاري؟»
• «شو في مصاري بالصندوق؟»
• «شو في بضاعة ناطرة تسليم؟» أو «شو قرّب يخلص؟»
هلّق بجاوب على الأسئلة بس. التسجيل بالصوت جايي بعدين.`,
  fr: `Bonjour 👋 Je suis l’assistant de la boutique. Envoyez-moi un message vocal ou écrit, par exemple :
• « Combien on a vendu aujourd’hui ? » ou « Quel bénéfice ce mois-ci ? »
• « Combien il reste de frigos LG ? »
• « Combien doit Mamadou ? » ou « Qui nous doit de l’argent ? »
• « Combien il y a dans la caisse ? »
• « Qu’est-ce qui reste à livrer ? » ou « Quel stock est bas ? »
Pour l’instant je réponds aux questions ; l’enregistrement par la voix viendra ensuite.`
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

export async function handle(update, env){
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
  let r;
  try { r = await understandAny(env, S, {audio, text: audio ? null : text}); }
  catch (e){
    console.error(e);
    const who = e.who === 'openai' ? 'OpenAI' : e.who === 'claude' ? 'Claude' : providerOf(env) === 'gemini' ? 'Google' : 'network', code = `${who} ${e.status || ''}`.trim();
    if (BUSY.has(e.status) && !/quota|billing|credit/i.test(e.message)) return send(env, chat, `⏳ خدمة الذكاء الاصطناعي مشغولة هلّق، جرّب بعد دقيقة.\nLe service d’IA est occupé, réessayez dans une minute. (${code})`);
    await mergeDoc(env, 'config', 'bot', {lastError: {at: new Date().toISOString(), message: String(e.message || e).slice(0, 400)}}, [['lastError']]).catch(() => {});
    return send(env, chat, `⚠️ ما قدرت إفهم هالرسالة، خبّر سمير.\nJe n’ai pas pu traiter ce message, prévenez Samer. (${code})`);
  }
  const body = answer(r.name, r.args || {}, {S, D, core, today: todayStr()});
  const heard = audio && r.args && r.args.heard ? `🎙️ <i>${esc(r.args.heard)}</i>\n\n` : '';
  return send(env, chat, heard + body, {reply_parameters: {message_id: msg.message_id, allow_sending_without_reply: true}});
}

// A message that fails gets a short error reply, and the error is kept in config/bot.lastError for /setup.
async function reportError(env, update, e){
  const text = String((e && e.message) || e || 'unknown error').slice(0, 400);
  console.error('message failed', (e && e.stack) || e);
  const chat = update && update.message && update.message.chat && update.message.chat.id;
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
    const hook = await tg(env, 'setWebhook', {url: `${url.origin}/telegram`, secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message'], drop_pending_updates: true});
    checks.webhook = hook.ok ? 'ok' : 'failed: ' + (hook.description || '');
    await tg(env, 'setMyCommands', {commands: [{command: 'help', description: 'شو فيني إسأل / Aide'}]});
  } catch (e){ checks.webhook = 'error: ' + e.message; }
  // What Telegram saw when it last tried to deliver a message here (read before setWebhook clears it).
  if (info && info.ok){ const i = info.result || {}; checks.telegram_delivery = {waiting_messages: i.pending_update_count || 0, last_error: i.last_error_message ? `${new Date(i.last_error_date * 1000).toISOString()}: ${i.last_error_message}` : 'none'}; }
  try {
    const c = await loadRecords(env, {force: true}), bot = (c.config || {}).bot || {};
    checks.firestore = `ok: ${Object.keys(c.products || {}).length} products, ${Object.keys(c.sales || {}).length} sales, ${Object.keys(bot.users || {}).length} people with access`;
    if (bot.lastError) checks.last_bot_error = `${bot.lastError.at}: ${bot.lastError.message}`;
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
  async fetch(request, env, ctx){
    const url = new URL(request.url);
    if (url.pathname === '/telegram' && request.method === 'POST'){
      if (!env.WEBHOOK_SECRET || request.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('forbidden', {status: 403});
      const update = await request.json().catch(() => null);
      // Answer Telegram at once; the reply is sent from the background so slow audio never causes repeats.
      if (update) ctx.waitUntil(handle(update, env).catch(e => reportError(env, update, e)));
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
