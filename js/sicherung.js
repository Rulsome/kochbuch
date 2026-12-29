// Sicherung: eine Datei mit allen Rezepten, Bildern und Originalen. Ohne Oberflaeche.
// Aufbau: 8 Byte "KOCHBUCH", Fassung (uint32 LE), Laenge des Kopfs (uint32 LE), SHA-256 des Kopfs (32 Byte), Kopf als JSON, danach die Dateien hintereinander.
import { alle, hole, vorgang, setze } from './speicher.js';
import { hebeAn, pruefe, ZuNeu } from './format.js';
export const ART = 'kochbuch-sicherung', FASSUNG = 1, ANFANG = 48;
export class Unlesbar extends Error {}
export class Abbruch extends Error {}
const MAGIE = new TextEncoder().encode('KOCHBUCH');
const hash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
const dateiIds = r => [r.bildId, ...r.original.map(o => o.dateiId)].filter(Boolean);
export const dateiname = (d = new Date()) => `kochbuch-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.kochbuch`;
const pruefAbbruch = s => { if (s?.aborted) throw new Abbruch(); };

export async function erstelle({ ohne = new Set(), fortschritt = () => {}, signal } = {}) {
  const rezepte = (await alle('rezepte')).filter(r => !ohne.has(r.id)), ids = [...new Set(rezepte.flatMap(dateiIds))], dateien = [], teile = [], fehlend = [];
  for (const [i, id] of ids.entries()) {
    pruefAbbruch(signal); fortschritt(i, ids.length); const d = await hole('dateien', id); if (!d) { fehlend.push(id); continue; }
    const { blob, ...rest } = d; dateien.push({ ...rest, art: blob.type, groesse: blob.size, sha: await hash(await blob.arrayBuffer()) }); teile.push(blob);
  }
  pruefAbbruch(signal); const kopf = new TextEncoder().encode(JSON.stringify({ format: ART, version: FASSUNG, erstellt: new Date().toISOString(), rezepte, dateien, fehlend }));
  const vorn = new Uint8Array(ANFANG), v = new DataView(vorn.buffer); vorn.set(MAGIE); v.setUint32(8, FASSUNG, true); v.setUint32(12, kopf.length, true); vorn.set(new Uint8Array(await crypto.subtle.digest('SHA-256', kopf)), 16);
  const blob = new Blob([vorn, kopf, ...teile], { type: 'application/octet-stream' });
  await lies(blob, { signal, fortschritt }); // nur eine Datei ausgeben, die sich auch wieder einlesen laesst
  return { blob, rezepte: rezepte.length, dateien: dateien.length };
}
const text = x => typeof x === 'string', liste = (x, fn) => Array.isArray(x) && x.every(fn), zahlOderLeer = x => x === null || Number.isFinite(x), eindeutig = l => new Set(l).size === l.length;
function formGueltig(r) {
  return text(r.id) && !!r.id && text(r.titel) && zahlOderLeer(r.portionen) && liste(r.tags, text) && typeof r.favorit === 'boolean' && (r.bildId === null || text(r.bildId)) && text(r.erstellt) && text(r.geaendert)
    && liste(r.original, o => text(o?.dateiId) && text(o.name) && Array.isArray(o.seiten)) && liste(r.zutaten, z => text(z?.id) && text(z.name) && text(z.einheit) && zahlOderLeer(z.menge) && zahlOderLeer(z.mengeBis ?? null) && text(z.zusatz ?? ''))
    && liste(r.schritte, s => text(s?.id) && text(s.text) && liste(s.zutaten, x => text(x?.zutatId) && zahlOderLeer(x.anteil))) && liste(r.offen, o => text(o?.grund)) && !pruefe(r).length;
}
// Prueft die ganze Datei, bevor irgendetwas geschieht. Wirft Unlesbar oder ZuNeu.
export async function lies(blob, { fortschritt = () => {}, signal } = {}) {
  const falsch = grund => { throw new Unlesbar(grund); };
  if (blob.size < ANFANG) falsch('zu kurz');
  const vorn = new Uint8Array(await blob.slice(0, ANFANG).arrayBuffer()), v = new DataView(vorn.buffer); if (MAGIE.some((b, i) => vorn[i] !== b)) falsch('fremde Datei');
  const fassung = v.getUint32(8, true), lang = v.getUint32(12, true); if (fassung > FASSUNG) throw new ZuNeu('Sicherung aus neuerer Fassung');
  if (!fassung || ANFANG + lang > blob.size) falsch('abgeschnitten');
  const roh = await blob.slice(ANFANG, ANFANG + lang).arrayBuffer(); if (await hash(roh) !== [...vorn.slice(16)].map(x => x.toString(16).padStart(2, '0')).join('')) falsch('Kopf verändert');
  let k; try { k = JSON.parse(new TextDecoder().decode(roh)); } catch { falsch('Kopf'); }
  if (k?.format !== ART || !Array.isArray(k.rezepte) || !liste(k.dateien, d => text(d?.id) && text(d.sha) && Number.isInteger(d.groesse) && d.groesse >= 0) || !liste(k.fehlend, text)) falsch('Kopf');
  let rezepte; try { rezepte = k.rezepte.map(r => hebeAn(r)); } catch (e) { if (e instanceof ZuNeu) throw e; falsch('Rezept'); }
  if (!eindeutig(rezepte.map(r => r.id)) || !eindeutig(k.dateien.map(d => d.id)) || !rezepte.every(formGueltig)) falsch('Rezept');
  const da = new Set([...k.dateien.map(d => d.id), ...k.fehlend]); if (!rezepte.every(r => dateiIds(r).every(id => da.has(id)))) falsch('Datei fehlt');
  let ab = ANFANG + lang; const dateien = new Map();
  for (const [i, d] of k.dateien.entries()) {
    pruefAbbruch(signal); fortschritt(i, k.dateien.length); const teil = blob.slice(ab, ab += d.groesse);
    if (ab > blob.size || await hash(await teil.arrayBuffer()) !== d.sha) falsch('Datei verändert'); dateien.set(d.id, { angaben: d, teil });
  }
  if (ab !== blob.size) falsch('Länge');
  pruefAbbruch(signal); return { erstellt: k.erstellt, rezepte, dateien };
}
// Gleich heisst: gleicher Inhalt. Favorit und Zeitstempel machen kein anderes Rezept.
const geordnet = x => Array.isArray(x) ? x.map(geordnet) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().filter(k => x[k] !== undefined).map(k => [k, geordnet(x[k])])) : x;
const inhalt = ({ favorit, erstellt, geaendert, ...r }) => JSON.stringify(geordnet(r));
// Dieselbe Abweichung bekommt immer dieselbe Kennung. So ergibt zweimal Einlesen keine Doppel.
const kopieId = async r => (await hash(new TextEncoder().encode('kopie|' + inhalt(r)))).slice(0, 32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
export async function vergleiche(sicherung) {
  const da = new Map((await alle('rezepte')).map(r => [r.id, r])), neu = [], anders = []; let vorhanden = 0;
  for (const r of sicherung.rezepte) {
    const alt = da.get(r.id); if (!alt) { neu.push(r); continue; }
    if (inhalt(alt) === inhalt(r)) { vorhanden++; continue; }
    const id = await kopieId(r); if (da.has(id)) vorhanden++; else anders.push({ ...r, id, titel: `${r.titel} (aus Sicherung)` });
  }
  return { neu, anders, vorhanden };
}
// Ganz oder gar nicht. Vorhandenes wird nie ersetzt. Rueckgabe: Kennungen der wirklich neuen Rezepte.
export async function uebernimm(sicherung, rezepte, { fortschritt = () => {}, signal } = {}) {
  const ids = [...new Set(rezepte.flatMap(dateiIds))], bereit = [];
  for (const [i, id] of ids.entries()) {
    pruefAbbruch(signal); fortschritt(i, ids.length); const d = sicherung.dateien.get(id); if (!d) continue;
    const b = await d.teil.arrayBuffer(); if (await hash(b) !== d.angaben.sha) throw new Unlesbar('Datei verändert');
    const { art, groesse, sha, ...rest } = d.angaben; bereit.push({ ...rest, blob: new Blob([b], { type: art }) });
  }
  pruefAbbruch(signal); navigator.storage?.persist?.().catch(() => {});
  return vorgang(['rezepte', 'dateien'], 'readwrite', async s => {
    const neu = []; for (const r of rezepte) if (!await s.rezepte.hole(r.id)) { await s.rezepte.setze(r); neu.push(r.id); }
    for (const d of bereit) if (!await s.dateien.hole(d.id)) await s.dateien.setze(d);
    return neu;
  });
}
export const merkeSicherung = () => setze('werte', new Date().toISOString(), 'letzteSicherung');
