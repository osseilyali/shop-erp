// A small PDF writer for the bot's invoices and delivery notes: A4 pages, the PDF standard Helvetica fonts
// (WinAnsi: French accents, €, ’, –), text, lines, boxes and circles. No library, so it stays light on the
// Worker's CPU. Coordinates are in points from the TOP-left corner (A4 = 595 × 842).
const W_R = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 0, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 500, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500];
const W_B = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 0, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 556, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556];
const UNI = {"338": 140, "339": 156, "352": 138, "353": 154, "376": 159, "381": 142, "382": 158, "402": 131, "710": 136, "732": 152, "8211": 150, "8212": 151, "8216": 145, "8217": 146, "8218": 130, "8220": 147, "8221": 148, "8222": 132, "8224": 134, "8225": 135, "8226": 149, "8230": 133, "8240": 137, "8249": 139, "8250": 155, "8364": 128, "8482": 153};
export const A4 = {w: 595.28, h: 841.89};
const byteOf = ch => { const c = ch.codePointAt(0); if (c < 128 || (c >= 160 && c < 256)) return c; if (UNI[c]) return UNI[c]; if (c === 0x2212) return 45; if (c === 0x202F || c === 0x2009) return 32; return 63; };
const enc = s => { let o = ''; for (const ch of String(s ?? '')){ const b = byteOf(ch); o += b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : String.fromCharCode(b); } return o; };
export function textWidth(s, size, bold){ const t = bold ? W_B : W_R; let w = 0; for (const ch of String(s ?? '')){ const b = byteOf(ch); w += b >= 32 ? t[b - 32] || 556 : 0; } return w * size / 1000; }
export function wrap(s, size, bold, maxW){
  const out = []; let line = '';
  for (const word of String(s ?? '').split(/\s+/).filter(Boolean)){
    const t = line ? line + ' ' + word : word;
    if (textWidth(t, size, bold) <= maxW || !line) line = t; else { out.push(line); line = word; }
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}
const f2 = n => (Math.round(n * 100) / 100).toString();
const rgb = c => (c || [0, 0, 0]).map(v => f2(v)).join(' ');

export function makePdf(){
  const pages = []; let ops = null;
  const H = A4.h;
  const api = {
    page(){ ops = []; pages.push(ops); return api; },
    text(x, y, s, o = {}){
      const size = o.size || 10, font = o.bold ? 'F2' : o.italic ? 'F3' : 'F1', w = textWidth(s, size, o.bold);
      const px = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
      if (o.angle){ const a = o.angle * Math.PI / 180, c = Math.cos(a), si = Math.sin(a); ops.push(`BT /${font} ${size} Tf ${rgb(o.color)} rg ${f2(c)} ${f2(si)} ${f2(-si)} ${f2(c)} ${f2(px)} ${f2(H - y)} Tm (${enc(s)}) Tj ET`); }
      else ops.push(`BT /${font} ${size} Tf ${rgb(o.color)} rg 1 0 0 1 ${f2(px)} ${f2(H - y)} Tm (${enc(s)}) Tj ET`);
      return w;
    },
    line(x1, y1, x2, y2, o = {}){ ops.push(`${f2(o.width || 0.6)} w ${rgb(o.color)} RG ${f2(x1)} ${f2(H - y1)} m ${f2(x2)} ${f2(H - y2)} l S`); },
    rect(x, y, w, h, o = {}){ ops.push(`${o.fill ? rgb(o.fill) + ' rg ' : ''}${o.stroke ? f2(o.width || 0.6) + ' w ' + rgb(o.stroke) + ' RG ' : ''}${f2(x)} ${f2(H - y - h)} ${f2(w)} ${f2(h)} re ${o.fill && o.stroke ? 'B' : o.fill ? 'f' : 'S'}`); },
    circle(cx, cy, r, o = {}){
      const k = 0.5523 * r, X = cx, Y = H - cy;
      ops.push(`${f2(o.width || 1)} w ${rgb(o.color)} RG ${f2(X + r)} ${f2(Y)} m ${f2(X + r)} ${f2(Y + k)} ${f2(X + k)} ${f2(Y + r)} ${f2(X)} ${f2(Y + r)} c ${f2(X - k)} ${f2(Y + r)} ${f2(X - r)} ${f2(Y + k)} ${f2(X - r)} ${f2(Y)} c ${f2(X - r)} ${f2(Y - k)} ${f2(X - k)} ${f2(Y - r)} ${f2(X)} ${f2(Y - r)} c ${f2(X + k)} ${f2(Y - r)} ${f2(X + r)} ${f2(Y - k)} ${f2(X + r)} ${f2(Y)} c S`);
    },
    get pageCount(){ return pages.length; },
    bytes(title){
      const objs = [];
      const add = s => { objs.push(s); return objs.length; };
      const cat = add(''), pagesId = add('');
      const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      const fb = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      const fi = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
      const kids = [];
      for (const p of pages){
        const body = p.join('\n');
        const c = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
        kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${fb} 0 R /F3 ${fi} 0 R >> >> /Contents ${c} 0 R >>`));
      }
      objs[cat - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
      objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
      const info = add(`<< /Title (${enc(title || '')}) /Producer (OSSEILY ERP) >>`);
      let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const offs = [];
      objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
      out += `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const b = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 255;
      return b;
    }
  };
  return api;
}
