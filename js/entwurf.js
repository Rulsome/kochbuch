// Regeln fuer Kontrolle und Bearbeiten, ohne Oberflaeche. Alle Funktionen aendern das uebergebene Rezept.
import { ordneZu } from './mengen.js';
import { ausErkennung, neuesRezept } from './format.js';
export const schluessel = o => `${o.ort}|${o.id ?? ''}|${o.grund}`;
const OHNE = 'Keinem Schritt zugeordnet';
const abgeleitet = o => o.ort === 'schritt' || o.ort === 'zutat' && o.grund === OHNE;

// Mengen den Schritten neu zuordnen. Von Hand gesetzte Schritte (vonHand) bleiben, Bestaetigtes kommt nicht wieder.
export function ordneNeu(r, bestaetigt = []) {
  const zu = ordneZu(r.zutaten, r.schritte.map(s => s.text)), zs = new Set(r.zutaten.map(z => z.id)), ss = new Set(r.schritte.map(s => s.id)), offen = [];
  for (const s of r.schritte) s.zutaten = s.zutaten.filter(x => zs.has(x.zutatId));
  const belegt = new Map(); // von Hand vergebener Anteil je Zutat; automatische Schritte bekommen nur den Rest
  for (const s of r.schritte) if (s.vonHand) for (const x of s.zutaten) belegt.set(x.zutatId, (belegt.get(x.zutatId) ?? 0) + (x.anteil ?? 1));
  r.schritte.forEach((s, i) => {
    if (s.vonHand) { for (const x of s.zutaten) { const a = zu.schritte[i].find(y => r.zutaten[y.zutat].id === x.zutatId); x.imText = !!a?.imText && a.anteil === x.anteil; } return; } // steht die Menge noch so im Text?
    s.zutaten = zu.schritte[i].map(x => ({ ...x, zutatId: r.zutaten[x.zutat].id })).flatMap(x => { const frei = 1 - (belegt.get(x.zutatId) ?? 0); if (!belegt.has(x.zutatId)) return [x]; if (frei < .001) return []; return [x.anteil === null || x.anteil <= frei ? x : { ...x, anteil: frei, imText: false }]; }).map(({ zutatId, anteil, imText, unsicher }) => { if (unsicher) offen.push({ ort: 'schritt', id: s.id, grund: unsicher }); return { zutatId, anteil, imText }; }); });
  const benutzt = new Set(r.schritte.flatMap(s => s.zutaten.map(x => x.zutatId)));
  if (r.schritte.length) for (const z of r.zutaten) if (z.name && !benutzt.has(z.id)) offen.push({ ort: 'zutat', id: z.id, grund: OHNE });
  const alt = r.offen.filter(o => (!abgeleitet(o) || o.ort === 'schritt' && r.schritte.some(s => s.id === o.id && s.vonHand)) && (o.ort === 'zutat' ? zs.has(o.id) : o.ort === 'vorSchritt' ? ss.has(o.id) : true));
  const weg = new Set(bestaetigt), da = new Set();
  r.offen = [...alt, ...offen].filter(o => { const k = schluessel(o); return !weg.has(k) && !da.has(k) && da.add(k); });
  return r;
}
export const ohneEndung = n => n.replace(/\.[^.]{1,5}$/, '').replace(/[_]+/g, ' ').trim() || 'Rezept';
export function neuerEntwurf(rezept, teil = {}) { // was am Rezept nicht offen ist, gilt als bestaetigt
  const probe = ordneNeu(structuredClone(rezept)), da = new Set(rezept.offen.map(schluessel));
  return { id: crypto.randomUUID(), rezept: structuredClone(rezept), rezeptId: null, dateiId: null, quelle: '', text: null, bestaetigt: probe.offen.map(schluessel).filter(k => !da.has(k)), geaendert: false, teilmengen: {}, erstellt: Date.now(), ...teil };
}
export function rezeptAusErkennung(e, teil) {
  const r = ausErkennung(e, teil);
  for (const o of r.offen) if (o.ort === 'zutat' && o.grund === 'Menge unklar') { const z = r.zutaten.find(z => z.id === o.id); z.menge = z.mengeBis = null; } // Unklares bleibt leer
  return r;
}
export const leereZutat = () => ({ id: crypto.randomUUID(), menge: null, mengeBis: null, einheit: '', name: '', zusatz: '', gelesen: '', gruppe: '' });
export const leererSchritt = () => ({ id: crypto.randomUUID(), text: '', zutaten: [], });
export const leeresRezept = () => neuesRezept({ zutaten: [leereZutat()], schritte: [leererSchritt()] });

// Genau 1 heisst "Ganze Menge". Eine eingetragene Teilmenge bleibt Teilmenge, auch wenn sie gerade der Gesamtmenge gleicht.
export const alsTeil = a => Math.abs(a - 1) < 1e-9 ? 1 - 1e-8 : a;
// Neue Gesamtmenge: eingetragene Teilmengen bleiben gleich gross. "merk" (am Entwurf) haelt sie fest, solange keine Gesamtmenge da ist.
export function setzeMenge(r, z, neu, merk = {}) {
  const alt = z.menge; z.menge = neu.menge; z.mengeBis = neu.mengeBis; if (alt === z.menge) return;
  for (const s of r.schritte) if (s.vonHand) for (const x of s.zutaten) if (x.zutatId === z.id && x.anteil !== 1) {
    const k = `${s.id}|${z.id}`; if (alt && x.anteil !== null) merk[k] = x.anteil * alt;
    x.anteil = z.menge && merk[k] ? alsTeil(merk[k] / z.menge) : null;
  }
}
export const vergissTeil = (merk, s, zutatId) => { delete merk[`${s.id}|${zutatId}`]; };
export const nameMitZusatz = z => z.name + (z.zusatz ? `, ${z.zusatz}` : '');
export function setzeName(z, text) { const t = text.replace(/\s+/g, ' ').trim(), m = t.match(/^((?:\([^)]*\)|[^,(])*?)(?:,\s*(.*)|\s*\(([^()]*)\))$/); z.name = (m ? m[1] : t).trim(); z.zusatz = (m ? m[2] ?? m[3] : '').trim(); }
// Leere Zeilen weglassen, dann ist das Rezept speicherbar.
export function bereinige(r, bestaetigt) {
  r.titel = r.titel.trim(); r.zutaten = r.zutaten.filter(z => z.name || z.menge !== null);
  for (const z of r.zutaten) if (!z.name && !r.offen.some(o => o.id === z.id && o.grund === 'Zutat unklar')) r.offen.push({ ort: 'zutat', id: z.id, grund: 'Zutat unklar' });
  r.schritte = r.schritte.filter(s => s.text.trim()); for (const s of r.schritte) s.text = s.text.trim();
  ordneNeu(r, bestaetigt); r.geaendert = new Date().toISOString(); return r;
}
