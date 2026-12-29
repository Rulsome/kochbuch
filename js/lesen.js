// PDF und Bild zu Textzeilen, alles auf dem Geraet. Teile: {t, x, y (von oben), b, h, sicher 0..100}
import { sichererWorker } from "./sicher.js";
const LIB = new URL('../lib/', import.meta.url).href;
const MENGE_ALLEIN = /^(ca\.?\s*)?[\d½¼¾⅓⅔⅛.,/\s–-]+\s*\p{L}{0,8}\.?$/u;

function zuZeilen(teile) {
  const z = [];
  for (const t of [...teile].sort((a, b) => a.y - b.y)) {
    const m = t.y + t.h / 2, l = z.findLast(l => Math.abs(l.m - m) < Math.max(l.h, t.h) * .5);
    if (l) { l.teile.push(t); l.m = (l.m * (l.teile.length - 1) + m) / l.teile.length; l.h = Math.max(l.h, t.h); } else z.push({ m, h: t.h, teile: [t] });
  }
  for (const l of z) { l.teile.sort((a, b) => a.x - b.x); let s = '', e = null; for (const t of l.teile) { s += (e !== null && t.x - e > t.h * .12 && !s.endsWith(' ') ? ' ' : '') + t.t; e = t.x + t.b; } l.text = s.trim(); l.sicher = Math.min(...l.teile.map(t => t.sicher ?? 100)); }
  return z.sort((a, b) => a.m - b.m);
}
function spalte(teile) { // senkrechte Luecke, die kein Teil kreuzt
  if (teile.length < 6) return null;
  const s = [...teile].sort((a, b) => a.x - b.x), h = s.map(t => t.h).sort((a, b) => a - b)[s.length >> 1]; let rechts = -Infinity, best = null;
  for (const t of s) { if (rechts > -Infinity && t.x - rechts > h * 1.2 && (!best || t.x - rechts > best.w)) best = { w: t.x - rechts, x: (t.x + rechts) / 2 }; rechts = Math.max(rechts, t.x + t.b); }
  if (!best) return null;
  const l = teile.filter(t => t.x < best.x), r = teile.filter(t => t.x >= best.x), zl = zuZeilen(l), zr = zuZeilen(r);
  if (zl.length < 3 || zr.length < 3) return null;
  if (zl.filter(z => MENGE_ALLEIN.test(z.text) || /^\d+[.)]$/.test(z.text)).length > zl.length * .5) return null; // Mengenspalte oder Schrittnummern
  return [l, r];
}
export function ordneZeilen(teile) {
  const s = spalte(teile); if (s) return [...ordneZeilen(s[0]), ...ordneZeilen(s[1])];
  const z = zuZeilen(teile);
  for (let k = 1; k < z.length - 2; k++) { const rest = z.slice(k).flatMap(l => l.teile); if (spalte(rest)) return [...z.slice(0, k), ...ordneZeilen(rest)]; }
  return z;
}
export async function oeffnePdf(daten) { // Aufrufer schliesst mit schliessePdf
  const pdf = await import(LIB + "pdf/pdf.min.mjs"); pdf.GlobalWorkerOptions.workerPort ??= sichererWorker(LIB + "pdf/pdf.worker.min.mjs");
  return pdf.getDocument({ data: daten, standardFontDataUrl: LIB + "pdf/standard_fonts/" }).promise;
}
export const schliessePdf = dok => dok.loadingTask.destroy();
export async function maleSeite(dok, n, breite) {
  const s = await dok.getPage(n), v = s.getViewport({ scale: breite / s.getViewport({ scale: 1 }).width }), c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height);
  await s.render({ canvasContext: c.getContext("2d"), canvas: c, viewport: v }).promise; s.cleanup(); return c;
}
export async function dokZeilen(dok, melde = () => {}) { // wirft melde einen Fehler, bricht das Lesen ab
  const seiten = [];
  for (let n = 1; n <= dok.numPages; n++) {
    melde(n, dok.numPages); const s = await dok.getPage(n), v = s.getViewport({ scale: 1 }), c = await s.getTextContent();
    seiten.push(ordneZeilen(c.items.filter(i => i.str?.trim()).map(i => { const h = Math.hypot(i.transform[2], i.transform[3]) || i.height; return { t: i.str, x: i.transform[4], y: v.height - i.transform[5] - h, b: i.width, h }; })));
  }
  return seiten;
}
export async function pdfZeilen(daten, melde) { const dok = await oeffnePdf(daten); try { return await dokZeilen(dok, melde); } finally { await schliessePdf(dok); } }
// Typische Lesefehler am Zeilenanfang: ı, l, I statt 1; fehlender Abstand nach EL/TL.
export const bessereZahlen = t => t.replace(/^(\d+)(EL|TL|kg|g|ml)(?=\s|\p{Lu})/u, "$1 $2 ").replace(/\s+/g, " ").replace(/^[ıIl|](?=[.)]?\s)/, "1").replace(/^(\d+) (EL|TL)(?=\p{Lu}\p{Ll})/u, "$1 $2 ");
export let letzteWorte = null; // nur fuer Messungen
let arbeiter = null;
// Ungleiches Licht ausgleichen: durch den stark weichgezeichneten Hintergrund teilen, Grautoene spreizen.
export async function bereiteBildVor(blob) {
  const b = await createImageBitmap(blob), f = Math.min(1, 2600 / Math.max(b.width, b.height)), w = Math.round(b.width * f), h = Math.round(b.height * f);
  const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0, w, h);
  const k = new OffscreenCanvas(Math.max(1, w >> 5), Math.max(1, h >> 5)), kx = k.getContext("2d"); kx.imageSmoothingQuality = "high"; kx.filter = "blur(2px)"; kx.drawImage(c, 0, 0, k.width, k.height);
  const g = new OffscreenCanvas(w, h), gx = g.getContext("2d", { willReadFrequently: true }); gx.imageSmoothingQuality = "high"; gx.drawImage(k, 0, 0, w, h);
  const a = x.getImageData(0, 0, w, h), d = a.data, hg = gx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / Math.max(20, hg[i] * .3 + hg[i + 1] * .59 + hg[i + 2] * .11); d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (v - .35) * 420)); }
  x.putImageData(a, 0, 0); return c.convertToBlob({ type: "image/png" });
}
export async function bildZeilen(bild, melde = () => {}) {
  if (!arbeiter) { const m = await import(LIB + 'texterkennung/tesseract.esm.min.js'), T = m.default ?? m;
    arbeiter = await T.createWorker('deu', 1, { workerPath: LIB + 'texterkennung/worker.min.js', corePath: LIB + 'texterkennung', langPath: LIB + 'texterkennung', workerBlobURL: true, cacheMethod: 'none', logger: x => melde(x.progress) }); }
  const { data } = await arbeiter.recognize(await bereiteBildVor(bild), { rotateAuto: true }, { blocks: true, text: true });
  const worte = (data.blocks ?? []).flatMap(b => b.paragraphs).flatMap(p => p.lines).flatMap(l => { const h = l.bbox.y1 - l.bbox.y0; return l.words.filter(w => w.text.trim()).map(w => ({ t: w.text, x: w.bbox.x0, y: l.bbox.y0, b: w.bbox.x1 - w.bbox.x0, h, sicher: w.confidence })); });
  letzteWorte = worte;
  return ordneZeilen(worte.filter(w => /[\p{L}\d½¼¾⅓⅔⅛]/u.test(w.t) || w.sicher > 60)).map(z => ({ ...z, text: bessereZahlen(z.text) }));
}
export async function schliesseTexterkennung() { await arbeiter?.terminate(); arbeiter = null; }
