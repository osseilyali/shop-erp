// The shop's invoice and delivery note as PDF files, laid out like the app's printed "simple" invoice
// (black text and thin lines, the shop's monogram in the free space), with the same words and numbers.
import { sum, r3, invNoS, shopInfoOf, frNum, frQty, frDate, montantEnLettres, payLabelFrOf } from '../core.js';
import { makePdf, wrap, textWidth, A4 } from './pdf.js';

const GRAY = [0.42, 0.42, 0.42], LIGHT = [0.8, 0.8, 0.8], FAINT = [0.9, 0.9, 0.9], RED = [0.85, 0.2, 0.2];
const L = 40, R = A4.w - 40, BOTTOM = A4.h - 60;

export function staffNameOf(S, e){
  if (!e) return '';
  if (String(e).startsWith('telegram:')){ const u = ((S.bot || {}).users || {})[String(e).slice(9)]; return `${(u && u.name) || 'Owner'} (by voice)`; }
  if (e === 'imported') return 'Claude version';
  const m = (S.members || {})[e]; return (m && m.name) || String(e).split('@')[0];
}
const itemDetail = (S, i) => { const p = S.products[i.productId] || {}; return [i.brand != null ? i.brand : p.brand, i.sku != null ? i.sku : p.sku].filter(Boolean).join(' · '); };
const initialsOf = name => { const w = String(name || '').trim().split(/\s+/).filter(Boolean); return ((w[0] || 'S')[0] + ((w[1] || '')[0] || '')).toUpperCase(); };

// shop block on the left, document title on the right; returns the y below the rule
function header(pdf, sh, title, no, dateLine){
  let y = 52;
  pdf.text(L, y, sh.shopName, {size: 17, bold: true});
  pdf.text(R, y, title, {size: title.length > 10 ? 15 : 19, bold: true, align: 'right'});
  let ly = y + 15;
  for (const t of [sh.tagline, sh.address, sh.phone ? `Tél : ${sh.phone}` : '', sh.email].filter(Boolean))
    for (const part of wrap(t, 8.5, false, 300)){ pdf.text(L, ly, part, {size: 8.5, color: t === sh.tagline ? GRAY : undefined}); ly += 11.5; }
  pdf.text(R, y + 17, `N° ${no}`, {size: 11, bold: true, align: 'right'});
  pdf.text(R, y + 31, dateLine, {size: 9, align: 'right'});
  y = Math.max(ly, y + 40) + 4;
  pdf.line(L, y, R, y, {width: 1});
  return y + 18;
}
function clientBlock(pdf, y, label, name, address, phone, extra){
  const w = pdf.text(L, y, `${label} `, {size: 9.5, color: GRAY});
  pdf.text(L + w, y, name || '—', {size: 10, bold: true});
  if (address) pdf.text(L + w + textWidth(name || '—', 10, true), y, ` — ${address}`, {size: 9.5});
  y += 14;
  if (phone){ const w2 = pdf.text(L, y, 'Tél : ', {size: 9.5, color: GRAY}); pdf.text(L + w2, y, phone, {size: 9.5}); y += 14; }
  if (extra){ const w3 = pdf.text(L, y, extra[0], {size: 9.5, color: GRAY}); pdf.text(L + w3, y, extra[1], {size: 9.5}); y += 14; }
  return y + 6;
}
// a table that continues on the next page when it is full; cols: [{t, x, align, w}]
function table(pdf, y, cols, rows, newPage){
  const head = yy => { pdf.line(L, yy - 11, R, yy - 11, {width: 0.8}); cols.forEach(c => pdf.text(c.align === 'right' ? c.x + c.w : c.align === 'center' ? c.x + c.w / 2 : c.x, yy, c.t, {size: 8.5, bold: true, align: c.align})); pdf.line(L, yy + 5, R, yy + 5, {width: 0.8}); return yy + 19; };
  y = head(y);
  for (const r of rows){
    const nameLines = wrap(r.cells[1], 9.5, false, cols[1].w - 6), h = 12 * nameLines.length + (r.detail ? 10 : 0) + 6;
    if (y + h > BOTTOM){ y = head(newPage()); }
    cols.forEach((c, k) => {
      if (k === 1){ nameLines.forEach((t, j) => pdf.text(c.x, y + 12 * j, t, {size: 9.5})); if (r.detail) pdf.text(c.x, y + 12 * nameLines.length - 1, r.detail, {size: 7.5, color: GRAY}); }
      else pdf.text(c.align === 'right' ? c.x + c.w : c.align === 'center' ? c.x + c.w / 2 : c.x, y, r.cells[k], {size: 9.5, bold: !!r.bold && k === cols.length - 1, align: c.align});
    });
    y += h;
    pdf.line(L, y - 9, R, y - 9, {width: 0.4, color: LIGHT});
  }
  return y + 4;
}
function footer(pdf, sh, left, right, meta){
  const y = A4.h - 108;
  pdf.line(L + 10, y, L + 170, y, {width: 0.5, color: GRAY}); pdf.line(R - 170, y, R - 10, y, {width: 0.5, color: GRAY});
  pdf.text(L + 90, y + 13, left, {size: 9, align: 'center'}); pdf.text(R - 90, y + 13, right, {size: 9, align: 'center'});
  if (sh.footer) wrap(`NB : ${sh.footer}`, 8, false, R - L).forEach((t, j) => pdf.text(A4.w / 2, y + 40 + 10 * j, t, {size: 8, color: GRAY, align: 'center'}));
  if (meta) pdf.text(A4.w / 2, A4.h - 40, meta, {size: 7, color: GRAY, align: 'center'});
}

export function invoicePdf(S, D, s){
  const sh = shopInfoOf(S.settings || {}), k = s.customerId ? S.customers[s.customerId] : null;
  const rem = Math.max(0, D.invRemain[s.id] || 0), paid = s.total - rem, no = invNoS(s);
  const name = k ? k.name : (s.walkin || 'Client de passage');
  const pdf = makePdf().page();
  let y = header(pdf, sh, 'FACTURE', no, `${sh.city}, le ${frDate(s.date)}`);
  y = clientBlock(pdf, y, 'Client :', name, k && k.address, k && k.phone);
  const cols = [{t: 'N°', x: L, w: 22}, {t: 'Désignation', x: L + 26, w: 250}, {t: 'Qté', x: 320, w: 50, align: 'center'}, {t: 'P. unitaire', x: 375, w: 85, align: 'right'}, {t: 'Prix total', x: 465, w: R - 465, align: 'right'}];
  const rows = s.items.map((i, x) => ({cells: [String(x + 1), i.name, frQty(i.qty), frNum(i.price), frNum(i.qty * i.price)], detail: itemDetail(S, i)}));
  const more = () => { pdf.page(); pdf.text(L, 50, `${sh.shopName} — Facture N° ${no} (suite)`, {size: 9, color: GRAY}); return 80; };
  y = table(pdf, y + 4, cols, rows, more);
  // totals on the right
  const sums = [...(s.discount ? [['Sous-total', `${frNum(s.subtotal)} GNF`], ['Remise', `− ${frNum(s.discount)} GNF`]] : []), ['Total', `${frNum(s.total)} GNF`, true],
    [`Payé${paid > 0 ? ` (${payLabelFrOf(S, s)})` : ''}`, `${frNum(paid)} GNF`], ['Reste à payer', `${frNum(rem)} GNF`, true, true]];
  if (y + sums.length * 16 + 60 > BOTTOM - 60) y = more();
  for (const [lbl, val, bold, rule] of sums){
    if (rule){ pdf.line(330, y - 11, R, y - 11, {width: 0.8}); }
    pdf.text(335, y, lbl, {size: 9.5, bold, color: bold ? undefined : GRAY}); pdf.text(R, y, val, {size: bold ? 11 : 9.5, bold, align: 'right'}); y += 16;
  }
  y += 8;
  const words = `${montantEnLettres(s.total)} (${frNum(s.total)} GNF).`;
  const lead = 'Arrêtée la présente facture à la somme de : ';
  wrap(lead + words, 9, false, R - L).forEach((t, j) => { pdf.text(L, y + 12 * j, t, {size: 9, italic: j > 0 || t.length > lead.length}); }); y += 12 * wrap(lead + words, 9, false, R - L).length + 4;
  if (s.note){ wrap(`Note : ${s.note}`, 9, false, R - L).forEach(t => { pdf.text(L, y, t, {size: 9}); y += 12; }); }
  // the monogram in the free space, as on the printed invoice
  const room = A4.h - 130 - y;
  if (pdf.pageCount === 1 && room > 150 && s.items.length <= 7){
    const big = s.items.length <= 4 && !s.note && !s.discount, cy = y + room / 2, r = big ? 62 : 40;
    pdf.circle(A4.w / 2, cy - (big ? 6 : 4), r, {color: FAINT, width: 2});
    pdf.text(A4.w / 2, cy + (big ? 12 : 8), initialsOf(sh.shopName), {size: big ? 50 : 32, bold: true, color: FAINT, align: 'center'});
    if (big){ pdf.text(A4.w / 2, cy + r + 14, 'Merci de votre confiance', {size: 10, italic: true, color: LIGHT, align: 'center'}); if (sh.tagline) pdf.text(A4.w / 2, cy + r + 27, sh.tagline, {size: 7.5, color: LIGHT, align: 'center'}); }
  }
  footer(pdf, sh, 'Le Gérant', 'Le Client', s.by ? `Servi par ${staffNameOf(S, s.by)}` : '');
  if (s.void) pdf.text(A4.w / 2 - 150, A4.h / 2 + 60, 'ANNULÉE', {size: 80, bold: true, color: RED, angle: 30});
  return {bytes: pdf.bytes(`Facture ${no}`), name: `Facture ${no}.pdf`};
}

export function deliveryPdf(S, D, s, d){
  const sh = shopInfoOf(S.settings || {}), k = s.customerId ? S.customers[s.customerId] : null;
  const n = s.dlv.findIndex(x => x.id === d.id), upTo = s.dlv.slice(0, n + 1), no = `${invNoS(s)}-L${n + 1}`;
  const rows = s.items.map((i, x) => ({i, now: +d.items[x] || 0, left: r3(i.qty - Math.min(i.qty, sum(upTo, y => +y.items[x] || 0)))})).filter(r => r.now > 0 || r.left > 0);
  const pdf = makePdf().page();
  let y = header(pdf, sh, 'BON DE LIVRAISON', no, `${sh.city}, le ${frDate(d.date)}`);
  y = clientBlock(pdf, y, 'Client :', k ? k.name : (s.walkin || 'Client'), k && k.address, k && k.phone, ['Facture : ', `N° ${invNoS(s)} du ${frDate(s.date)}`]);
  const cols = [{t: 'N°', x: L, w: 22}, {t: 'Désignation', x: L + 26, w: 300}, {t: 'Qté livrée', x: 380, w: 80, align: 'center'}, {t: 'Reste à livrer', x: 465, w: R - 465, align: 'center'}];
  y = table(pdf, y + 4, cols, rows.map((r, x) => ({cells: [String(x + 1), r.i.name, r.now ? frQty(r.now) : '—', r.left ? frQty(r.left) : '—'], detail: itemDetail(S, r.i)})), () => { pdf.page(); return 80; });
  y += 6;
  if (d.note){ wrap(`Note : ${d.note}`, 9, false, R - L).forEach(t => { pdf.text(L, y, t, {size: 9}); y += 12; }); }
  const partial = rows.some(r => r.left > 0);
  pdf.text(L, y, partial ? 'Livraison partielle. Le reste sera livré ultérieurement.' : 'Livraison complète. Toute la marchandise de cette facture a été livrée.', {size: 9, bold: true});
  footer(pdf, {...sh, footer: ''}, 'Livré par', 'Reçu par (nom et signature)', d.by ? `Enregistré par ${staffNameOf(S, d.by)}` : '');
  return {bytes: pdf.bytes(`Bon de livraison ${invNoS(s)}`), name: `Bon de livraison ${no}.pdf`};
}
