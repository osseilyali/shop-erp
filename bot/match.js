// Finding the product or customer he meant, the way a shop assistant would: spelling mistakes, singular/plural,
// Arabic or French words for the same thing, brand only, and the words he taught the bot before.
// Returns {id} when one is clearly meant, {options: [ids]} when he should tap one, or {} when nothing fits.

// Lowercase, no French accents, and Arabic written one way: no short vowels or shadda (برّاد = براد), one alef, ى = ي, ة = ه.
const strip = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
// Different words people use for the same thing → one word.
const SAME = [
  ['frigo', 'frigos', 'frigidaires', 'refrigerateur', 'refrigerateurs', 'frigidaire', 'fridge', 'براد', 'برادات', 'برّاد', 'فريجيدير', 'فريجدير', 'تلاجة', 'ثلاجة'],
  ['congelateur', 'congelateurs', 'congelo', 'freezer', 'فريزر', 'جلاّد', 'جلاد'],
  ['tv', 'tele', 'television', 'televission', 'televiseur', 'تلفزيون', 'تلفزيونات', 'تلفاز'],
  ['clim', 'climatiseur', 'climatiseurs', 'split', 'مكيف', 'مكيّف', 'مكيفات'],
  ['laver', 'lavelinge', 'lave', 'غسالة', 'غسّالة', 'غسالات'],
  ['robinet', 'robinets', 'حنفية', 'حنفيّة', 'حنفيات', 'mitigeur', 'melangeur'],
  ['regulateur', 'regulator', 'stabilisateur', 'stabilizer', 'منظم', 'ستابيليزر'],
  ['cuisiniere', 'gaziniere', 'four', 'غاز', 'فرن'],
  ['ventilateur', 'ventilo', 'مروحة', 'مراوح'],
  ['samsung', 'سامسونغ', 'سامسونج', 'سامسنغ'], ['lg', 'ال جي', 'الجي', 'elji'], ['sharp', 'شارب'], ['hisense', 'هايسنس'], ['haier', 'هاير'], ['nasco', 'ناسكو'], ['tcl', 'تي سي ال'], ['midea', 'ميديا']
];
const CANON = new Map(); for (const g of SAME) for (const w of g) CANON.set(strip(w).replace(/[^a-z0-9؀-ۿ]+/g, ''), g[0]);
const STOP = new Set(['de', 'du', 'des', 'le', 'la', 'les', 'l', 'd', 'un', 'une', 'et', 'a', 'pour', 'avec', 'the', 'of', 'and', 'من', 'ال', 'و', 'لل', 'تبع', 'تبعين',
  'madame', 'mme', 'mlle', 'monsieur', 'mr', 'mdm', 'مدام', 'مسيو']); // titles: "Mme Barry" finds Barry
const singular = w => w.length > 4 && /[sx]$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w;
// Arabic: "the" and "with the" in front (البراد، بالبراد), two or many at the end (برادين، برادات، غسالتين).
const AR_FRONT = /^(?:وال|بال|فال|كال|لل|ال)(?=[\u0600-\u06FF]{3})/;
const AR_END = /(?:ين|ان|ات)$/;
function canon(w){
  const tries = [w, singular(w)];
  if (/[\u0600-\u06FF]/.test(w)){
    const front = w.replace(AR_FRONT, '');
    for (const x of [front, w]) if (x.length > 4 && AR_END.test(x)){ const st = x.replace(AR_END, ''); tries.push(st, st.replace(/ت$/, 'ه')); }
    tries.splice(1, 0, front);
  }
  for (const x of tries) if (CANON.has(x)) return CANON.get(x);
  return /[\u0600-\u06FF]/.test(w) ? w.replace(AR_FRONT, '') : singular(w);
}
export function tokens(text){
  let t = strip(text).replace(/ال جي/g, 'lg').replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
  return t.split(' ').filter(Boolean).map(canon).filter(w => !STOP.has(w));
}
export const keyOf = text => tokens(text).join(' ');

function near(a, b){
  if (a === b) return true;
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) return true;
  const la = a.length, lb = b.length, max = Math.max(la, lb) >= 7 ? 2 : Math.max(la, lb) >= 4 ? 1 : 0;
  if (!max || Math.abs(la - lb) > max) return false;
  let prev = Array.from({length: lb + 1}, (_, i) => i);
  for (let i = 1; i <= la; i++){
    const cur = [i]; let best = i;
    for (let j = 1; j <= lb; j++){ cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
    if (best > max) return false; prev = cur;
  }
  return prev[lb] <= max;
}
// Share of his words found in the item's words (exact words count a little more than near ones).
function score(qt, it){
  if (!qt.length) return 0;
  let s = 0;
  for (const q of qt){ if (it.includes(q)) s += 1; else if (it.some(w => near(q, w))) s += 0.8; }
  return s / qt.length;
}
function decide(ranked){
  if (!ranked.length) return {};
  const [a, b] = ranked;
  if (a.s >= 0.99 && !(b && b.s >= 0.99)) return {id: a.id};                 // only one has every word
  if (a.s >= 0.6 && (!b || a.s - b.s >= 0.34)) return {id: a.id};             // clearly better than the rest
  return {options: ranked.filter(r => r.s >= Math.max(0.5, a.s - 0.34)).slice(0, 6).map(r => r.id), partial: a.s < 0.99};
}

export function findProduct(S, {id, candidates, query}, aliases = {}){
  const active = Object.entries(S.products || {}).filter(([, p]) => p.active !== false);
  if (id && S.products[id] && S.products[id].active !== false) return {id};
  const learned = aliases[keyOf(query)];
  if (learned && S.products[learned] && S.products[learned].active !== false) return {id: learned};
  const qt = tokens(query);
  const ranked = active.map(([k, p]) => ({id: k, s: score(qt, tokens(`${p.name} ${p.brand || ''} ${p.sku || ''} ${p.category || ''}`))})).filter(r => r.s >= 0.5).sort((x, y) => y.s - x.s);
  const fromAI = (candidates || []).filter(k => S.products[k] && S.products[k].active !== false);
  if (!ranked.length) return fromAI.length === 1 ? {id: fromAI[0]} : fromAI.length ? {options: fromAI.slice(0, 6)} : {};
  const d = decide(ranked);
  // the AI's own short list breaks a tie between look-alikes
  if (d.options && fromAI.length){ const both = d.options.filter(k => fromAI.includes(k)); if (both.length === 1 && !d.partial) return {id: both[0]}; if (both.length) return {options: both, partial: d.partial}; }
  return d;
}

export const findCustomer = (S, q, aliases) => findPerson(S.customers || {}, q, aliases);
export const findSupplier = (S, q, aliases) => findPerson(S.suppliers || {}, q, aliases);
function findPerson(people, {id, name}, aliases = {}){
  if (id && people[id]) return {id};
  const learned = aliases[keyOf(name)];
  if (learned && people[learned]) return {id: learned};
  const qt = tokens(name);
  if (!qt.length) return {};
  const ranked = Object.entries(people).map(([k, c]) => ({id: k, s: score(qt, tokens(`${c.name} ${c.phone || ''}`)), exact: strip(c.name).trim() === strip(name).trim()})).filter(r => r.s >= 0.5).sort((x, y) => (y.exact - x.exact) || (y.s - x.s));
  if (ranked.length && ranked[0].exact && !(ranked[1] && ranked[1].exact)) return {id: ranked[0].id};
  return decide(ranked);
}

// Learn a phrase only when it has words of his own (a nickname, a size, a misspelling). Generic words like "frigo"
// or a first name shared by several customers are never tied to one choice, so the bot keeps asking for those.
export function hasOwnWords(S, query, group){
  const vocab = new Set();
  const people = group === 'customers' || group === 'suppliers';
  for (const x of Object.values(S[group] || {})) for (const t of tokens(people ? `${x.name} ${x.phone || ''}` : `${x.name} ${x.brand || ''} ${x.sku || ''} ${x.category || ''}`)) vocab.add(t);
  return tokens(query).some(t => !vocab.has(t));
}
