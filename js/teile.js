// Grosse Bausteine im Hintergrund auf das Geraet laden. Ein halb geladener Teil gilt als fehlend.
// Fotos und Gesten kommen als eigene Zeilen dazu, sobald die App sie benutzt.
const LIB = new URL('../lib/', import.meta.url).href, FERTIG = LIB + 'fertig';
const S = n => 'pdf/standard_fonts/' + n;
export const TEILE = { pdf: { name: 'PDF lesen', cache: 'teil-pdf-6.5.438', bytes: 2639699, dateien: ['pdf/pdf.min.mjs', 'pdf/pdf.worker.min.mjs', ...['', 'Bold', 'BoldItalic', 'Italic'].flatMap(a => [S(`FoxitFixed${a}.pfb`), S(`FoxitSerif${a}.pfb`)]), S('FoxitDingbats.pfb'), S('FoxitSymbol.pfb'), ...['Regular', 'Bold', 'BoldItalic', 'Italic'].map(a => S(`LiberationSans-${a}.ttf`))] } };
export const lage = new EventTarget();
export const stand = Object.fromEntries(Object.keys(TEILE).map(k => [k, { zustand: 'wartet', geladen: 0 }]));
const geht = 'caches' in self, laufend = new Map(); // ohne https oder localhost gibt es keinen Speicher dafuer
const setze = (k, zustand, geladen = 0) => { Object.assign(stand[k], { zustand, geladen }); lage.dispatchEvent(new Event('neu')); if (zustand === 'bereit') lage.dispatchEvent(new Event('bereit')); };
export class TeilFehlt extends Error { constructor(teil, zustand) { super('Teil fehlt: ' + teil); this.teil = teil; this.zustand = zustand; } }
export const istDa = async k => { if (!geht || !await caches.has(TEILE[k].cache)) return false; return !!await (await caches.open(TEILE[k].cache)).match(FERTIG); };
async function lade(k) {
  const t = TEILE[k]; if (await istDa(k)) return setze(k, 'bereit');
  setze(k, 'laedt');
  try {
    const l = []; let n = 0;
    for (const d of t.dateien) {
      const a = await fetch(LIB + d + '?laden', { cache: 'no-cache' }); if (!a.ok) throw new Error(`${d}: ${a.status}`);
      const stuecke = [], leser = a.body.getReader(); for (let s; !(s = await leser.read()).done;) { stuecke.push(s.value); n += s.value.length; setze(k, 'laedt', n); }
      l.push([d, new Response(new Blob(stuecke), { headers: { 'Content-Type': a.headers.get('Content-Type') ?? 'application/octet-stream' } })]);
    }
    const c = await caches.open(t.cache); for (const [d, a] of l) await c.put(LIB + d, a);
    await c.put(FERTIG, new Response('1')); // zuletzt
    for (const alt of await caches.keys()) if (alt.startsWith(`teil-${k}-`) && alt !== t.cache) await caches.delete(alt);
    setze(k, 'bereit');
  } catch (e) { const z = e.name === 'QuotaExceededError' ? 'voll' : navigator.onLine === false ? 'offline' : 'fehler'; setze(k, z); throw new TeilFehlt(k, z); }
}
// Vor jeder Benutzung aufrufen: laedt den Teil, falls er fehlt. Wirft TeilFehlt.
export function brauche(k) { if (!geht) return Promise.resolve(); if (!laufend.has(k)) laufend.set(k, lade(k).finally(() => laufend.delete(k))); return laufend.get(k); }
export async function ladeAlle() { for (const k of Object.keys(TEILE)) try { await brauche(k); } catch (e) { if (!(e instanceof TeilFehlt)) console.warn(e); } }
export const mb = n => (n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace('.', ',');
export function zustandText(k) { const s = stand[k]; return { bereit: 'Bereit', wartet: 'Wartet', laedt: `Wird geladen, ${mb(s.geladen)} von ${mb(TEILE[k].bytes)} MB`, offline: 'Fehlt noch, kein Internet', fehler: 'Laden hat nicht geklappt', voll: 'Speicher voll' }[s.zustand]; }
export const kernBereit = async () => !!(await navigator.serviceWorker?.getRegistration())?.active;
export function richteEin() { // einmal beim Start
  navigator.serviceWorker?.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => lage.dispatchEvent(new Event('neu'))).catch(e => console.warn(e));
  if (!geht) return; setTimeout(ladeAlle, 1000); addEventListener('online', ladeAlle);
}
