// Importe abarbeiten: Datei ablegen, lesen, Entwuerfe anlegen. Laeuft unabhaengig vom Bildschirm weiter.
import { oeffnePdf, schliessePdf, dokZeilen, maleSeite } from './lesen.js';
import { erkenneRezepte, ausText } from './erkennen.js';
import { rezeptAusErkennung, neuerEntwurf, ohneEndung } from './entwurf.js';
import { neuesRezept } from './format.js';
import { vorgang, alle, hole, setze, raeumeAuf } from './speicher.js';
import { brauche, istDa, TeilFehlt } from './teile.js';
export const lage = new EventTarget();
export const stand = { laeuft: false, liste: [], id: null, seite: 0, seiten: 0, neue: [], laedtTeil: false, fehlt: null };
const melde = () => lage.dispatchEvent(new Event('neu'));
class Abbruch extends Error {}
let abbruch = false, lauf = null, weckAuf = null;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

export async function lege(datei) { const blob = new Blob([await datei.arrayBuffer()], { type: datei.type }); return { id: crypto.randomUUID(), name: datei.name ?? 'Datei', typ: datei.type, blob, pruefsumme: hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())) }; }
export async function nimmAn(dateien) {
  const l = []; for (const d of dateien) l.push(await lege(d));
  await vorgang(['dateien', 'importe'], 'readwrite', async s => { let n = Date.now(); for (const d of l) { await s.dateien.setze(d); await s.importe.setze({ id: crypto.randomUUID(), dateiId: d.id, name: d.name, zustand: 'wartet', grund: '', erstellt: n++ }); } });
}
export const wartende = async () => (await alle('importe')).filter(i => i.zustand === 'wartet').sort((a, b) => a.erstellt - b.erstellt);
export const fehlerhafte = async () => (await alle('importe')).filter(i => i.zustand === 'fehler').sort((a, b) => a.erstellt - b.erstellt);
export const laeuftSchon = () => !!lauf;
export function starte() { return lauf ??= arbeite().finally(() => { lauf = null; stand.laeuft = false; stand.id = null; melde(); }); }
async function arbeite() {
  abbruch = false; const l = await wartende();
  Object.assign(stand, { laeuft: true, fehlt: null, neue: [], liste: l.map(i => ({ id: i.id, name: i.name, text: 'Wartet' })) }); melde();
  for (const i of l) {
    if (abbruch) break;
    const z = stand.liste.find(x => x.id === i.id); z.text = 'Wird gelesen'; stand.id = i.id; stand.seite = 0; stand.seiten = 0; melde();
    try { const n = await eine(i); z.text = n.text; stand.neue.push(...n.ids); }
    catch (e) {
      if (e instanceof Abbruch) break;
      if (e instanceof TeilFehlt) { stand.fehlt = e.zustand; for (const x of stand.liste.slice(l.indexOf(i))) x.text = 'Wartet auf „PDF lesen“'; await merkeAufTeil(); break; } // Dateien bleiben in der Warteschlange
      const grund = e?.name === 'PasswordException' ? 'passwort' : /^(InvalidPDF|MissingPDF|FormatError|UnknownError)/.test(e?.name ?? '') ? 'kaputt' : e?.grund;
      if (!grund) throw e; // z. B. Speicher voll: Datei bleibt in der Warteschlange
      await vorgang(['importe'], 'readwrite', async s => { if (await s.importe.hole(i.id)) await s.importe.setze({ ...i, zustand: 'fehler', grund }); }); z.text = 'Nicht lesbar'; z.fehler = true;
    }
    melde();
  }
}
const alsBild = c => new Promise(ja => c.toBlob(ja, 'image/jpeg', .8));
async function eine(i) {
  const d = await hole('dateien', i.dateiId); if (!d) throw Object.assign(new Error('Datei fehlt'), { grund: 'kaputt' });
  const pruef = () => { if (abbruch) throw new Abbruch(); };
  const fehlte = !await istDa('pdf'); if (fehlte) await merkeAufTeil(); // uebersteht auch ein Neuladen mitten im Laden
  stand.laedtTeil = true; melde();
  try { await Promise.race([brauche('pdf'), new Promise((_, nein) => { weckAuf = () => nein(new Abbruch()); })]); } finally { stand.laedtTeil = false; weckAuf = null; }
  if (fehlte) await merkeAufTeil(false);
  pruef(); const dok = await oeffnePdf(await d.blob.arrayBuffer());
  try {
    const seiten = await dokZeilen(dok, (n, von) => { pruef(); stand.seite = n; stand.seiten = von; melde(); });
    const zeilen = seiten.flatMap((s, n) => s.map(z => ({ text: z.text.replace(/\s+/g, ' ').trim(), seite: n + 1 }))).filter(z => z.text);
    if (zeilen.map(z => z.text).join('').replace(/[^\p{L}]/gu, '').length < 20) throw Object.assign(new Error('Keine Schrift'), { grund: 'schrift' });
    const texte = zeilen.map(z => z.text), funde = erkenneRezepte(texte.join('\n')).filter(e => e.zutaten.length || e.schritte.length), bilder = new Map(), entwuerfe = [];
    const original = s => [{ dateiId: d.id, name: d.name, pruefsumme: d.pruefsumme, seiten: s }];
    const bild = async n => { if (!bilder.has(n)) { const blob = await alsBild(await maleSeite(dok, n, 800)); bilder.set(n, { id: crypto.randomUUID(), name: 'Seite', typ: 'image/jpeg', blob }); } return bilder.get(n).id; };
    const nenne = r => { if (!r.titel) r.titel = ohneEndung(d.name); };
    for (const e of funde) {
      pruef(); const s = [...new Set(zeilen.slice(e.von, e.bis).map(z => z.seite))], r = rezeptAusErkennung(e, { original: original(s), bildId: await bild(s[0]) }); nenne(r);
      entwuerfe.push(neuerEntwurf(r, { dateiId: d.id, quelle: `${d.name}, Seite ${s.length > 1 ? s[0] + '–' + s.at(-1) : s[0]}`, text: texte.slice(e.von, e.bis), einzeln: funde.length === 1 }));
    }
    if (!funde.length) { // Ausweg: Text in der Kontrolle zuordnen
      const s = Array.from({ length: dok.numPages }, (_, n) => n + 1), r = neuesRezept({ titel: ohneEndung(d.name), original: original(s), bildId: await bild(1), offen: ['Titel nicht gefunden', 'Zutaten nicht gefunden', 'Zubereitung nicht gefunden'].map(grund => ({ ort: 'rezept', id: null, grund })) });
      entwuerfe.push(neuerEntwurf(r, { dateiId: d.id, quelle: d.name, text: texte, zuordnen: true, einzeln: true }));
    }
    pruef(); entwuerfe.forEach((e, n) => { e.erstellt = i.erstellt + n / 1000; });
    await vorgang(['importe', 'entwuerfe', 'dateien'], 'readwrite', async s => {
      if (!await s.importe.hole(i.id)) throw new Abbruch();
      for (const b of bilder.values()) await s.dateien.setze(b); for (const e of entwuerfe) await s.entwuerfe.setze(e); await s.importe.loesche(i.id);
    });
    return { ids: entwuerfe.map(e => e.id), text: funde.length ? `${funde.length} ${funde.length === 1 ? 'Rezept' : 'Rezepte'} erkannt` : 'Text gelesen, bitte zuordnen' };
  } finally { await schliessePdf(dok); }
}
// Zuordnung des Nutzers auf einen Entwurf anwenden; Bild, Original, Tags und Kennung bleiben.
export function ordneText(entwurf, zutatenAb, schritteAb) {
  const alt = entwurf.rezept, r = rezeptAusErkennung(ausText(entwurf.text, zutatenAb, schritteAb), { id: alt.id, bildId: alt.bildId, original: alt.original, tags: alt.tags, favorit: alt.favorit, erstellt: alt.erstellt });
  if (!r.titel) r.titel = alt.titel; if (r.portionen === null) r.portionen = alt.portionen;
  return { ...neuerEntwurf(r), id: entwurf.id, dateiId: entwurf.dateiId, quelle: entwurf.quelle, text: entwurf.text, einzeln: entwurf.einzeln, erstellt: entwurf.erstellt, geaendert: true, zuordnen: false, reste: entwurf.reste };
}
// Lesen anhalten, Dateien bleiben in der Warteschlange.
export async function haltAn() { abbruch = true; weckAuf?.(); await lauf?.catch(() => {}); await merkeAufTeil(); }
const merkeAufTeil = async (an = true) => { const l = await wartende(); await vorgang(['importe'], 'readwrite', async s => { for (const i of l) await s.importe.setze({ ...i, aufTeil: an }); }); };
// Liest Dateien, die nur auf den Baustein gewartet haben. Die Marke faellt vorher weg, damit eine Datei, die die App abstuerzen laesst, das nicht bei jedem Start tut.
export async function liesNach() {
  const l = (await wartende()).filter(i => i.aufTeil); if (!l.length || lauf) return false;
  await vorgang(['importe'], 'readwrite', async s => { for (const { aufTeil, ...i } of l) await s.importe.setze(i); }); await starte(); return true;
}
// Entfernt nur, was noch wartet. Rueckgabe: Funktionen fuer Rueckgaengig und Endgueltig.
export async function brichAb() {
  abbruch = true; weckAuf?.(); const warten = await wartende();
  await vorgang(['importe'], 'readwrite', async s => { for (const i of warten) await s.importe.loesche(i.id); }); await lauf?.catch(() => {});
  return { fertig: stand.neue.length, zurueck: async () => { for (const i of warten) await setze('importe', i); }, danach: () => raeumeAuf(warten.map(i => i.dateiId)) };
}
