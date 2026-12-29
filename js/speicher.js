// Ablage auf dem Geraet (IndexedDB). Rezepte, Entwuerfe, Importe und Dateien liegen getrennt.
import { hebeAn, ZuNeu } from './format.js';
const NAME = 'kochbuch', ALLE = ['rezepte', 'entwuerfe', 'importe', 'dateien', 'werte'];
let db = null;
function oeffne() {
  return db ??= new Promise((ja, nein) => {
    const a = indexedDB.open(NAME, 1);
    a.onupgradeneeded = () => { for (const n of ALLE) if (!a.result.objectStoreNames.contains(n)) a.result.createObjectStore(n, n === 'werte' ? undefined : { keyPath: 'id' }); };
    a.onsuccess = () => { a.result.onversionchange = () => { a.result.close(); db = null; }; a.result.onclose = () => { db = null; }; ja(a.result); };
    a.onerror = () => { db = null; nein(a.error); };
  });
}
const warte = a => new Promise((ja, nein) => { a.onsuccess = () => ja(a.result); a.onerror = () => nein(a.error); });
const huelle = s => ({ hole: k => warte(s.get(k)), alle: () => warte(s.getAll()), setze: (w, k) => warte(k === undefined ? s.put(w) : s.put(w, k)), loesche: k => warte(s.delete(k)) });
// Alles in fn geschieht ganz oder gar nicht.
export async function vorgang(namen, modus, fn) {
  const d = await oeffne();
  return new Promise((ja, nein) => {
    const t = d.transaction(namen, modus); let erg, fehler;
    t.oncomplete = () => ja(erg); t.onabort = () => nein(fehler ?? t.error);
    Promise.resolve(fn(Object.fromEntries(namen.map(n => [n, huelle(t.objectStore(n))])))).then(x => { erg = x; }, e => { fehler = t.error ?? e; try { t.abort(); } catch { nein(fehler); } });
  });
}
export const hole = (n, k) => vorgang([n], 'readonly', async s => { const x = await s[n].hole(k); return n === 'rezepte' && x ? hebeAn(x) : x; });
export const alle = n => vorgang([n], 'readonly', async s => { const l = await s[n].alle(); return n === 'rezepte' ? l.map(r => hebeAn(r)) : l; });
export const setze = (n, w, k) => vorgang([n], 'readwrite', s => s[n].setze(w, k));
export const loesche = (n, k) => vorgang([n], 'readwrite', s => s[n].loesche(k));
export const wert = async (k, sonst) => (await hole('werte', k)) ?? sonst;
export const istVoll = e => e?.name === 'QuotaExceededError';
export const istZuNeu = e => e instanceof ZuNeu;

const dateienVon = r => [r?.bildId, ...(r?.original ?? []).map(o => o.dateiId)];
// Dateien entfernen, auf die nichts mehr verweist. In einem Vorgang, damit nichts Neues dazwischenkommt.
export const raeumeAuf = kandidaten => vorgang(ALLE.slice(0, 4), 'readwrite', async s => {
  const [r, e, i] = await Promise.all([s.rezepte.alle(), s.entwuerfe.alle(), s.importe.alle()]);
  const da = new Set([...r.flatMap(dateienVon), ...e.flatMap(x => [...dateienVon(x.rezept), x.dateiId, x.erstesBild]), ...i.map(x => x.dateiId)]);
  for (const k of new Set(kandidaten)) if (k && !da.has(k)) await s.dateien.loesche(k);
});
export const loescheRezept = id => loescheRezepte([id]);
export async function loescheRezepte(ids) { // ganz oder gar nicht, samt Entwuerfen und Dateien
  const weg = await vorgang(['rezepte', 'entwuerfe'], 'readwrite', async s => {
    const l = [], ent = await s.entwuerfe.alle();
    for (const id of ids) { l.push(...dateienVon(await s.rezepte.hole(id))); await s.rezepte.loesche(id); for (const x of ent) if (x.rezeptId === id) { l.push(...dateienVon(x.rezept)); await s.entwuerfe.loesche(x.id); } }
    return l;
  });
  await raeumeAuf(weg);
}
export async function loescheEntwurf(id) {
  const e = await hole('entwuerfe', id); if (!e) return;
  await loesche('entwuerfe', id); await raeumeAuf([...dateienVon(e.rezept), e.dateiId, e.erstesBild, ...(e.reste ?? [])]);
}
// Entwuerfe austauschen, ganz oder gar nicht. Mit nachRuecken ruecken spaetere Entwuerfe derselben Datei einen Platz weiter.
export const tauscheEntwuerfe = (weg, her, nachRuecken = null) => vorgang(['entwuerfe'], 'readwrite', async s => {
  if (nachRuecken) for (const x of await s.entwuerfe.alle()) if (!x.rezeptId && x.dateiId === nachRuecken.dateiId && x.erstellt > nachRuecken.erstellt) await s.entwuerfe.setze({ ...x, erstellt: x.erstellt + .001 });
  for (const id of weg) await s.entwuerfe.loesche(id); for (const e of her) await s.entwuerfe.setze(e);
});
// Entwurf wird Rezept. Liefert das bisherige Rezept (oder undefined) fuer "Rueckgaengig".
export async function speichereRezept(rezept, entwurfId) {
  navigator.storage?.persist?.().catch(() => {});
  return vorgang(['rezepte', 'entwuerfe'], 'readwrite', async s => { const alt = await s.rezepte.hole(rezept.id); await s.rezepte.setze(rezept); if (entwurfId) await s.entwuerfe.loesche(entwurfId); return alt; });
}
