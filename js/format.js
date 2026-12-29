// Das Rezeptformat. Jede Aenderung am Aufbau erhoeht VERSION und bekommt einen Schritt in HEBE.
export const FORMAT = 'kochbuch-rezept', VERSION = 2;
const HEBE = {
  // 2: "genau" an einer Zutat im Schritt = Teilmenge als Zahl eingetragen, sonst ein Anteil ("die Hälfte")
  1: r => ({ ...r, version: 2, schritte: r.schritte.map(s => !s.vonHand ? s : { ...s, zutaten: s.zutaten.map(x => x.anteil === null || x.anteil === 1 ? x : { ...x, genau: true }) }) }),
};
export class ZuNeu extends Error {}
const id = () => crypto.randomUUID();

export function neuesRezept(teil = {}) {
  const jetzt = new Date().toISOString();
  return { format: FORMAT, version: VERSION, id: id(), titel: '', portionen: null, tags: [], favorit: false, bildId: null, original: [], zutaten: [], schritte: [], offen: [], erstellt: jetzt, geaendert: jetzt, ...teil };
}
// Ergebnis der Erkennung (Verweise ueber Position) -> Rezept (Verweise ueber feste Kennungen)
export function ausErkennung(e, teil = {}) {
  const zutaten = e.zutaten.map(z => ({ id: id(), menge: z.menge, mengeBis: z.mengeBis, einheit: z.einheit, name: z.name, zusatz: z.zusatz, gelesen: z.gelesen, gruppe: z.gruppe ?? '' })), offen = e.unsicher.filter(u => typeof u === "string").map(grund => ({ ort: "rezept", id: null, grund }));
  const schritte = e.schritte.map(s => { const sid = id(); return { id: sid, text: s.text, zutaten: s.zutaten.map(x => { if (x.unsicher) offen.push({ ort: 'schritt', id: sid, grund: x.unsicher }); return { zutatId: zutaten[x.zutat].id, anteil: x.anteil, imText: x.imText }; }) }; });
  for (const u of e.unsicher) if (u.vor !== undefined) offen.push({ ort: "vorSchritt", id: schritte[u.vor].id, grund: u.grund }); // Luecke liegt vor diesem Schritt
  e.zutaten.forEach((z, i) => { if (z.unsicher) offen.push({ ort: "zutat", id: zutaten[i].id, grund: z.unsicher }); });
  for (const i of e.ohneSchritt) offen.push({ ort: 'zutat', id: zutaten[i].id, grund: 'Keinem Schritt zugeordnet' });
  return neuesRezept({ titel: e.titel, portionen: e.portionen, zutaten, schritte, offen, ...teil });
}
// Alte Fassungen anheben; das uebergebene Objekt bleibt unveraendert. Neuere werden abgelehnt, nie beschnitten.
export function hebeAn(r, stufen = HEBE, ziel = VERSION) {
  if (r?.format !== FORMAT || !Number.isInteger(r.version)) throw new Error('Kein Kochbuch-Rezept');
  if (r.version > ziel) throw new ZuNeu('Aus einer neueren App-Fassung');
  let x = structuredClone(r); while (x.version < ziel) { const v = x.version; x = stufen[v](x); if (x.version !== v + 1) throw new Error(`Stufe ${v} fehlerhaft`); }
  return x;
}
export function pruefe(r) { // Liste der Fehler, leer = gueltig
  const f = [], zs = new Set(r.zutaten?.map(z => z.id)); if (!r.id) f.push('id fehlt'); if (!r.titel?.trim()) f.push('Titel fehlt');
  for (const z of r.zutaten ?? []) if (!(z.menge === null || Number.isFinite(z.menge) && z.menge > 0)) f.push(`Menge ungültig: ${z.name}`);
  for (const s of r.schritte ?? []) for (const x of s.zutaten) { if (!zs.has(x.zutatId)) f.push('Verweis auf fehlende Zutat'); if (!(x.anteil === null || x.anteil > 0)) f.push('Anteil ungültig'); }
  return f;
}
