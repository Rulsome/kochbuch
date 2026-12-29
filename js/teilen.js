// Einen Entwurf in zwei Rezepte teilen, zwei Entwuerfe zu einem zusammenlegen. Ohne Oberflaeche; die uebergebenen Entwuerfe bleiben unveraendert.
import { ordneNeu, alsTeil, ohneEndung, nameMitZusatz } from './entwurf.js';
import { neuesRezept, hebeAn } from './format.js';
import { istZubereitung } from './erkennen.js';
const NICHT = 'Nicht übernommen: ', stelle = (grund, ort = 'rezept', id = null) => ({ ort, id, grund });
const rund = n => Math.round(n * 1e6) / 1e6;
const offeneKopie = alt => { const e = structuredClone(alt); e.rezept = hebeAn(e.rezept); e.teilmengen ??= {}; ordneNeu(e.rezept, e.bestaetigt); return e; };
// Anteil umrechnen. Eine eingetragene Teilmenge ("genau") bleibt eine, auch wenn sie jetzt der Gesamtmenge gleicht.
const skala = (x, f) => { if (x.anteil === null) return; const n = x.anteil * f; x.anteil = x.genau ? alsTeil(n) : Math.abs(n - 1) < 1e-6 ? 1 : n; };
const mal = (z, f) => { z.menge = rund(z.menge * f); if (z.mengeBis) z.mengeBis = rund(z.mengeBis * f); };

// Jeder Schritt behaelt seine Mengen und offenen Stellen. Wo die Zuordnung jetzt etwas anderes ergaebe, gelten sie als von Hand gesetzt.
function halte(r, bestaetigt) {
  const bild = l => l.map(x => `${x.zutatId}|${x.anteil === null ? '?' : x.anteil.toFixed(5)}`).sort().join(), stellen = r.offen.filter(o => o.ort === 'schritt');
  const gruende = (l, s) => l.filter(o => o.ort === 'schritt' && o.id === s.id).map(o => o.grund).sort().join(), soll = new Map(r.schritte.map(s => [s.id, structuredClone(s.zutaten)]));
  for (;;) { // endet: jede Runde setzt mindestens einen weiteren Schritt fest
    ordneNeu(r, bestaetigt);
    const anders = r.schritte.filter(s => !s.vonHand && (bild(s.zutaten) !== bild(soll.get(s.id)) || gruende(r.offen, s) !== gruende(stellen, s)));
    if (!anders.length) return r;
    for (const s of anders) { s.zutaten = structuredClone(soll.get(s.id)); s.vonHand = true; r.offen = [...r.offen.filter(o => o.ort !== 'schritt' || o.id !== s.id), ...stellen.filter(o => o.id === s.id)]; }
  }
}
// Zeile des gelesenen Texts, mit der ein Schritt beginnt; -1, wenn sie sich nicht sicher finden laesst.
export function zeileVon(text, schritte, nr) {
  const l = text.map(z => z.replace(/^\d+[.)]\s+/, '')), kopf = l.findIndex(z => istZubereitung(z)); let ab = kopf + 1, da = -1;
  for (const s of schritte.slice(0, nr + 1)) { da = -1; for (let i = ab; i < l.length; i++) if (l[i].length > 2 && s.text.startsWith(l[i].replace(/-$/, '')) && (da < 0 || l[i].length > l[da].length)) da = i; if (da >= 0) ab = da + 1; }
  return da;
}
// "Ab hier neues Rezept": [vorderer Entwurf, neuer Entwurf], oder null beim ersten Schritt.
export function teile(alt, schrittId) {
  const e = offeneKopie(alt), r = e.rezept, ab = r.schritte.findIndex(s => s.id === schrittId); if (ab < 1) return null;
  const vorn = r.schritte.slice(0, ab), hinten = r.schritte.slice(ab), zv = [], zh = [], neueStellen = [], geteilt = { ...e.geteilt }, merk = {}, zeile = e.text ? zeileVon(e.text, r.schritte, ab) : -1;
  const wo = (l, z) => l.flatMap(s => s.zutaten.filter(x => x.zutatId === z.id)), summe = l => ({ da: l.length > 0, unklar: l.some(x => x.anteil === null), summe: l.reduce((m, x) => m + (x.anteil ?? 0), 0) });
  const nutzt = r.zutaten.map(z => [summe(wo(vorn, z)), summe(wo(hinten, z))]), letzte = nutzt.findLastIndex(n => n[0].da), erste = nutzt.findIndex((n, i) => i > letzte && n[1].da);
  for (const [k, w] of Object.entries(e.teilmengen)) if (hinten.some(s => k.startsWith(s.id + '|'))) { merk[k] = w; delete e.teilmengen[k]; }
  r.zutaten.forEach((z, i) => {
    const [v, h] = nutzt[i];
    if (!v.da && (h.da || erste >= 0 && i > erste)) return zh.push(z); // nur hinten gebraucht, oder ungenutzt mitten in der hinteren Liste
    zv.push(z); if (!h.da) return;
    const k = { ...structuredClone(z), id: crypto.randomUUID() }, xs = wo(hinten, z); zh.push(k); geteilt[k.id] = { von: z.id }; // in beiden Teilen gebraucht: Menge aufteilen, nie verdoppeln
    for (const o of r.offen) if (o.ort === 'zutat' && o.id === z.id && o.grund !== 'Keinem Schritt zugeordnet') neueStellen.push({ ...o, id: k.id });
    if (z.menge !== null && h.unklar) neueStellen.push(stelle('Menge unklar', 'zutat', k.id));
    if (z.menge !== null && !h.summe) { k.menge = k.mengeBis = null; geteilt[k.id].voll = true; for (const x of xs) { x.anteil = 1; delete x.genau; } } // vorn steht weiter die ganze Menge
    else if (z.menge !== null) {
      const rest = Math.max(1 - h.summe, v.summe); mal(k, h.summe); for (const x of xs) skala(x, 1 / h.summe);
      if (rest > 1e-6) { mal(z, rest); for (const x of wo(vorn, z)) skala(x, 1 / rest); } else { z.menge = z.mengeBis = null; r.offen.push(stelle('Menge unklar', 'zutat', z.id)); }
    }
    for (const s of hinten) { const a = `${s.id}|${z.id}`; if (a in merk) { merk[`${s.id}|${k.id}`] = merk[a]; delete merk[a]; } }
    for (const x of xs) x.zutatId = k.id;
  });
  const spaeter = o => zeile >= 0 && o.grund.startsWith(NICHT) && e.text.findLastIndex(z => z.length > 2 && o.grund.slice(NICHT.length).startsWith(z)) >= zeile;
  const zutatenFehlen = l => l.length ? [] : [stelle('Zutaten nicht gefunden')], andere = r.offen.filter(o => o.ort !== 'rezept');
  const n = neuesRezept({ titel: r.original[0] ? ohneEndung(r.original[0].name) : '', bildId: r.original.length ? e.erstesBild ?? r.bildId : null, original: structuredClone(r.original), zutaten: zh, schritte: hinten,
    offen: [stelle('Titel nicht gefunden'), ...zutatenFehlen(zh), ...r.offen.filter(o => o.ort === 'rezept' && spaeter(o)), ...structuredClone(andere), ...neueStellen] });
  const neu = { id: crypto.randomUUID(), rezept: n, rezeptId: null, dateiId: e.dateiId, quelle: e.quelle, text: zeile >= 0 ? e.text.slice(zeile) : e.text && [...e.text], bestaetigt: e.bestaetigt.filter(k => !k.startsWith('rezept|')), geaendert: true, teilmengen: merk, geteilt: { ...geteilt }, einzeln: false, erstellt: e.erstellt + .001 };
  r.offen = [...r.offen.filter(o => o.ort !== 'rezept' || !spaeter(o)), ...zutatenFehlen(zv)]; r.zutaten = zv; r.schritte = vorn;
  if (zeile >= 0) e.text = e.text.slice(0, zeile); Object.assign(e, { geteilt, einzeln: false, geaendert: true });
  halte(r, e.bestaetigt); halte(n, neu.bestaetigt); return [e, neu];
}

const seiten = o => !o.seiten.length ? o.name : `${o.name}, Seite ${o.seiten.length > 1 ? o.seiten[0] + '–' + o.seiten.at(-1) : o.seiten[0]}`;
const gleich = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
// "Mit vorigem zusammenlegen": ein Entwurf mit der Kennung des vorigen. Was keinen Platz hat, steht als "Nicht uebernommen" da.
export function legeZusammen(voriger, dieser) {
  const v = offeneKopie(voriger), e = offeneKopie(dieser), a = v.rezept, b = e.rezept, hinweise = [], beide = !!(v.zuordnen && e.zuordnen);
  const ohneTitel = r => !r.titel.trim() || r.offen.some(o => o.grund === 'Titel nicht gefunden'), titelOffen = ohneTitel(a) && ohneTitel(b);
  if (ohneTitel(a) && !ohneTitel(b)) a.titel = b.titel; else if (!ohneTitel(b) && !gleich(a.titel, b.titel)) hinweise.push(b.titel);
  if (a.portionen === null) a.portionen = b.portionen; else if (b.portionen !== null && b.portionen !== a.portionen) hinweise.push(`${b.portionen} Portionen`);
  if (!beide) for (const d of [v, e]) if (d.zuordnen && d.text) hinweise.push(d.text.join(' '));
  const merk = { ...v.teilmengen, ...e.teilmengen }, geteilt = { ...v.geteilt, ...e.geteilt };
  // Beim Teilen aufgeteilte Zutaten wieder vereinen: gleicher Ursprung, gleiche Zeile
  const ursprung = id => { while (geteilt[id]) id = geteilt[id].von; return id; }, nutzer = id => [...a.schritte, ...b.schritte].flatMap(s => s.zutaten.filter(x => x.zutatId === id));
  b.zutaten = b.zutaten.filter(z => {
    const o = a.zutaten.find(o => ursprung(o.id) === ursprung(z.id)); if (!o || o.einheit !== z.einheit || nameMitZusatz(o) !== nameMitZusatz(z)) return true;
    const xs = nutzer(z.id), voll = geteilt[z.id]?.voll && o.menge !== null, unklar = b.offen.some(x => x.id === z.id && x.grund === 'Menge unklar');
    if (voll && z.menge !== null) for (const x of xs) skala(x, z.menge / o.menge); // die ganze Menge steht schon da
    else if (o.menge !== null && z.menge !== null) {
      const alles = rund(o.menge + z.menge); for (const x of nutzer(o.id)) skala(x, o.menge / alles); for (const x of xs) skala(x, z.menge / alles);
      if (o.mengeBis || z.mengeBis) o.mengeBis = rund((o.mengeBis ?? o.menge) + (z.mengeBis ?? z.menge)); o.menge = alles;
    } else if (o.menge !== null && unklar) for (const x of xs) x.anteil = null; else if (o.menge !== null || z.menge !== null) return true;
    for (const x of xs) x.zutatId = o.id; for (const s of b.schritte) { const k = `${s.id}|${z.id}`; if (k in merk) { merk[`${s.id}|${o.id}`] = merk[k]; delete merk[k]; } }
    return false;
  });
  const alle = [...a.offen, ...b.offen], hatte = g => alle.some(o => o.ort === 'rezept' && o.grund === g);
  a.zutaten = [...a.zutaten, ...b.zutaten]; a.schritte = [...a.schritte, ...b.schritte];
  a.offen = [...(titelOffen ? [stelle('Titel nicht gefunden')] : []), ...(hatte('Zutaten nicht gefunden') && !a.zutaten.some(z => z.name) ? [stelle('Zutaten nicht gefunden')] : []), ...(hatte('Zubereitung nicht gefunden') && !a.schritte.some(s => s.text.trim()) ? [stelle('Zubereitung nicht gefunden')] : []),
    ...alle.filter(o => o.ort !== 'rezept' || o.grund.startsWith(NICHT)), ...hinweise.map(t => stelle(NICHT + t))];
  for (const t of b.tags) if (!a.tags.some(x => gleich(x, t))) a.tags.push(t); a.favorit ||= b.favorit;
  for (const o of b.original) { const da = a.original.find(x => x.dateiId === o.dateiId); if (!da) a.original.push(o); else da.seiten = da.seiten.length && o.seiten.length ? [...new Set([...da.seiten, ...o.seiten])].sort((x, y) => x - y) : []; } // leer = alle Seiten
  const reste = [...(v.reste ?? []), ...(e.reste ?? []), a.bildId, v.erstesBild, b.bildId, e.erstesBild]; // Bilder, die spaeter niemand mehr braucht
  if (!v.erstesBild && e.erstesBild && b.bildId) { v.erstesBild = a.bildId ?? e.erstesBild; a.bildId = b.bildId; } else a.bildId ??= v.erstesBild ? null : b.bildId; // selbst gewaehltes Bild geht vor
  const text = !v.text || !e.text ? v.text ?? e.text : v.text.join('\n') === e.text.join('\n') ? v.text : [...v.text, ...e.text], tagRest = [v.tagRest, e.tagRest].filter(t => t?.trim()); if (tagRest.length > 1) a.tags.push(tagRest.pop().trim());
  Object.assign(v, { bestaetigt: [...new Set([...v.bestaetigt, ...e.bestaetigt])].filter(k => !hinweise.some(t => k.endsWith('|' + NICHT + t))), teilmengen: merk, geteilt, text, tagRest: tagRest[0] ?? '', zuordnen: beide, einzeln: false, geaendert: true, reste: [...new Set(reste.filter(Boolean))], quelle: a.original.length ? a.original.map(seiten).join(' und ') : v.quelle });
  halte(a, v.bestaetigt); return v;
}
