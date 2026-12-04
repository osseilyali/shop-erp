// The same pipeline as Deftere: OpenAI turns the voice note into text ("the ears"), Claude works out the question ("the brain").
// Both are paid per use from the accounts already funded for Deftere; neither uses the requests to train its models.
import { TOOLS, systemPrompt, waitingNote } from './gemini.js';

export class AIError extends Error { constructor(msg, status, who){ super(msg); this.status = status; this.who = who; } }
const BUSY = new Set([408, 429, 500, 502, 503, 504, 529]);
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ----- ears: OpenAI transcription ----- */
const TRANSCRIBE_MODELS = ['gpt-transcribe', 'gpt-4o-transcribe', 'whisper-1'];
export const transcribeModels = env => [...new Set([...(env.OPENAI_TRANSCRIBE_MODEL ? [env.OPENAI_TRANSCRIBE_MODEL] : []), ...TRANSCRIBE_MODELS])];

// A short hint with the shop's own words, so names like "Samsung RT-38" or "Mamadou" come out spelled right.
export function transcriptionHint(S){
  const brands = [...new Set(Object.values(S.products || {}).map(p => p.brand).filter(Boolean))];
  const names = [...new Set(Object.values(S.products || {}).filter(p => p.active !== false).map(p => p.name).filter(Boolean))];
  const people = Object.values(S.customers || {}).map(c => c.name).filter(Boolean);
  let hint = 'Voice note from the owner of an appliance and plumbing shop in Conakry. He speaks Lebanese Arabic and mixes in French words and numbers (millions of francs).';
  for (const [label, list] of [['Brands', brands], ['Products', names], ['Customers', people]]){
    const add = ` ${label}: ${list.join(', ')}.`;
    if (list.length && hint.length + add.length < 900) hint += add;
  }
  return hint;
}

function bytesOf(b64){ const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }

export async function transcribe(env, audio, hint){
  if (!env.OPENAI_API_KEY) throw new AIError('OPENAI_API_KEY is not set, so voice notes cannot be read', 401, 'openai');
  let last = null;
  for (const model of transcribeModels(env)){
    const form = new FormData();
    form.append('file', new Blob([bytesOf(audio.data)], {type: audio.mime || 'audio/ogg'}), 'voice.ogg');
    form.append('model', model);
    form.append('response_format', 'json');
    if (hint) form.append('prompt', hint);
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {method: 'POST', headers: {authorization: 'Bearer ' + env.OPENAI_API_KEY}, body: form});
    const j = await res.json().catch(() => null);
    if (res.ok) return {text: String((j && j.text) || '').trim(), model};
    const code = j && j.error && (j.error.code || j.error.type);
    last = new AIError(`OpenAI ${res.status}${code ? ' ' + code : ''}: ${(j && j.error && j.error.message) || ''}`.slice(0, 300), res.status, 'openai');
    // a model this account can't use (retired or not enabled): try the next one; anything else won't get better
    if (res.status === 404 || (res.status === 400 && /model/i.test(String(code) + ' ' + ((j && j.error && j.error.message) || '')))) continue;
    if (/quota|billing|credit/i.test(String(code) + ' ' + ((j && j.error && j.error.message) || ''))) throw last; // out of credit: another model won't help
    if (BUSY.has(res.status) && model !== transcribeModels(env).at(-1)){ await wait(800); continue; }
    throw last;
  }
  throw last || new AIError('OpenAI did not answer', 503, 'openai');
}

/* ----- brain: Claude with tools ----- */
// Gemini-style schemas (STRING, OBJECT…) to the JSON Schema Claude expects.
const toJsonSchema = s => {
  if (!s || typeof s !== 'object') return s;
  const o = {};
  for (const [k, v] of Object.entries(s)){
    if (k === 'type') o.type = String(v).toLowerCase();
    else if (k === 'properties') o.properties = Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, toJsonSchema(pv)]));
    else if (k === 'items') o.items = toJsonSchema(v);
    else o[k] = v;
  }
  return o;
};
export const CLAUDE_TOOLS = TOOLS.map(t => ({name: t.name, description: t.description, input_schema: toJsonSchema(t.parameters)}));
export const claudeModels = env => [...new Set([env.CLAUDE_MODEL || 'claude-haiku-5-5', 'claude-sonnet-5-5'])];

// models that refused a forced tool choice (learned at the first refusal, kept while the Worker runs)
export const FREE_CHOICE = new Set();
export async function claudeUnderstand(env, S, message){
  if (!env.ANTHROPIC_API_KEY) throw new AIError('ANTHROPIC_API_KEY is not set', 401, 'claude');
  // tool_choice "any" keeps the answer to one tool; models that refuse a forced choice get "auto" (they are told to call one)
  const body = (model, free) => JSON.stringify({
    model, max_tokens: 600, // no `temperature`: current Claude models refuse it
    system: [{type: 'text', text: systemPrompt(S), cache_control: {type: 'ephemeral'}}],
    tools: CLAUDE_TOOLS, tool_choice: {type: free ? 'auto' : 'any'},
    messages: [{role: 'user', content: free ? message + '\n\n(Answer by calling exactly one of the tools.)' : message}]
  });
  let last = null;
  const models = claudeModels(env);
  for (const [n, model] of [...models, models[0]].entries()){
    if (n === models.length) await wait(1500);
    const call = free => fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: {'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01'}, body: body(model, free)
    });
    let res = await call(FREE_CHOICE.has(model)), j = await res.json().catch(() => null);
    if (res.status === 400 && /tool_choice/i.test((j && j.error && j.error.message) || '') && !FREE_CHOICE.has(model)){ FREE_CHOICE.add(model); res = await call(true); j = await res.json().catch(() => null); }
    if (res.ok){
      const use = ((j && j.content) || []).find(b => b.type === 'tool_use');
      return use ? {name: use.name, args: use.input || {}, model} : {name: 'unclear', args: {lang: 'ar', heard: ''}, model};
    }
    last = new AIError(`Claude ${res.status}: ${(j && j.error && j.error.message) || ''}`.slice(0, 300), res.status, 'claude');
    if (BUSY.has(res.status) || res.status === 404) continue;
    throw last;
  }
  throw last || new AIError('Claude did not answer', 503, 'claude');
}

// Voice: transcribe, then Claude reads the text. Text: Claude directly. `heard` is the exact transcript.
export async function understandWithClaude(env, S, {audio, text, waiting}){
  let heard = '', ears = '';
  if (audio){
    const t = await transcribe(env, audio, transcriptionHint(S));
    heard = t.text; ears = t.model;
    if (!heard) return {name: 'unclear', args: {lang: 'ar', heard: ''}, model: ears};
  }
  const message = waitingNote(waiting) + (audio ? `Transcript of the owner's voice note (it may contain transcription mistakes; judge by sound and meaning). In "heard", rewrite it with names in Latin letters and numbers as digits:\n«${heard}»` : String(text || '').slice(0, 2000));
  const r = await claudeUnderstand(env, S, message);
  // the AI's version keeps his Arabic but writes names in Latin letters and numbers as digits; the raw transcript is the fallback
  if (audio) r.args = {...r.args, heard: String(r.args.heard || '').trim() || heard};
  r.model = ears ? `${ears} + ${r.model}` : r.model;
  return r;
}
