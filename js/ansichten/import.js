import { h, taste, symbol, symbolTaste, gehe, zeige, kopf, hinweis, menue, zahlwort, sicher, beimVerlassen, pfad, zurueck } from '../kern.js';
import { alle, hole, setze, loesche, loescheEntwurf, vorgang, raeumeAuf, tauscheEntwuerfe } from '../speicher.js';
import { brauche, istDa, lage as teilLage, stand as teilStand, TEILE, mb } from '../teile.js';
import { nimmAn, starte, laeuftSchon, stand, lage, brichAb, haltAn, wartende, fehlerhafte } from '../einlesen.js';
import { leeresRezept, neuerEntwurf, ohneEndung } from '../entwurf.js';
import { legeZusammen } from '../teilen.js';
import { verborgen } from './sammlung.js';

export const waehle = fn => h('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true, onchange: sicher(async e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) await fn(f); }) });
export async function importieren() {
  const feld = waehle(async f => { knopf.disabled = true; try { await nimmAn(f); } finally { knopf.disabled = false; } await gehe('/auslesen', true); });
  const knopf = taste('PDF wählen', () => feld.click(), { 'data-t': 'waehlen' }, 'voll');
  return [h('h1.start', 'Importieren'), h('div.stapel', feld, knopf, h('p.neben', 'Mehrere Dateien: erste lange drücken, weitere antippen.'),
    taste('Selbst eintippen', sicher(async ev => { const b = ev.currentTarget; if (b.disabled) return; b.disabled = true; const e = neuerEntwurf(leeresRezept()); await setze('entwuerfe', e); await gehe('/entwurf/' + e.id, true); }), { 'data-t': 'eintippen' }))];
}

export async function auslesen() {
  const oben = h('p'), balken = h('progress', { max: 1, value: 0, 'aria-label': 'Fortschritt' }), seite = h('p.neben'), liste = h('div.dateien'), kasten = h('div.stapel', { hidden: true }); let weg = false, verwirf = false;
  const male = () => {
    const n = stand.liste.findIndex(z => z.id === stand.id); oben.textContent = stand.liste.length ? `Datei ${Math.max(0, n) + 1} von ${stand.liste.length}` : '';
    balken.value = stand.liste.length ? (Math.max(0, n) + (stand.seiten ? stand.seite / stand.seiten : 0)) / stand.liste.length : 0; seite.textContent = stand.seiten ? `Seite ${stand.seite} von ${stand.seiten} wird gelesen` : stand.laedtTeil && teilStand.pdf.zustand === 'laedt' ? `PDF lesen wird einmalig geladen, ${mb(teilStand.pdf.geladen)} von ${mb(TEILE.pdf.bytes)} MB` : '';
    liste.replaceChildren(...stand.liste.map(z => h('div.datei', symbol(z.fehler ? 'warn' : /erkannt|gelesen,/.test(z.text) ? 'haken' : 'datei'), h('span', h('b', z.name), h('small', z.text)))));
  };
  const abbrechen = async () => { const a = await brichAb(); hinweis(a.fertig ? `Abgebrochen. ${zahlwort(a.fertig, 'Rezept', 'Rezepte')} kannst du noch prüfen.` : 'Abgebrochen. Es wurde nichts gespeichert.', { zurueck: async () => { await a.zurueck(); await gehe('/auslesen'); }, danach: a.danach }); };
  lage.addEventListener('neu', male); teilLage.addEventListener('neu', male);
  beimVerlassen(async () => { weg = true; lage.removeEventListener('neu', male); teilLage.removeEventListener('neu', male); if (verwirf) return abbrechen(); if (stand.laeuft) { if (stand.laedtTeil) { await haltAn(); hinweis('Deine Datei ist gespeichert und wird später gelesen.'); } else await abbrechen(); } });
  const zeigeFehlt = async () => {
    const erste = (await wartende())[0]; balken.hidden = true; kasten.hidden = false; male();
    kasten.replaceChildren(h('div.warnkasten', { 'data-t': 'teilFehlt' }, symbol('warn'), h('span', `${stand.fehlt === 'voll' ? 'Der Speicher ist voll. ' : stand.fehlt === 'offline' ? '' : 'Das Laden hat nicht geklappt. '}Zum Lesen von PDFs fehlt noch ein Teil der App. Dafür ist einmal Internet nötig. Deine Datei ist gespeichert.`)),
      taste('Erneut versuchen', () => { kasten.hidden = true; balken.hidden = false; los(); }, { 'data-t': 'nochmal' }, 'voll'), taste('Später lesen', zurueck, { 'data-t': 'spaeter' }), ...(erste ? [taste(stand.liste.length > 1 ? `„${erste.name}“ selbst abtippen` : 'Selbst abtippen', sicher(() => tippeAb(erste)), { 'data-t': 'abtippen' })] : []));
  };
  const los = async () => {
    let fehler = null; try { const schon = laeuftSchon(); await starte(); if (schon && !weg && !stand.fehlt && (await wartende()).length) await starte(); } catch (e) { fehler = e; } if (weg) return;
    if (fehler) { console.warn(fehler); hinweis(fehler.name === 'QuotaExceededError' ? 'Der Speicher ist voll. Es wurde nichts verändert.' : 'Das Auslesen wurde unterbrochen. Die Datei ist noch da.'); return gehe('/', true); }
    if (stand.fehlt) return zeigeFehlt();
    const kaputt = stand.liste.filter(z => z.fehler);
    if (stand.neue.length === 1 && !kaputt.length) await gehe('/entwurf/' + stand.neue[0], true);
    else if (!stand.neue.length && kaputt.length === 1) await gehe('/fehler/' + kaputt[0].id, true);
    else await gehe(stand.liste.length ? '/erkannt' : '/', true);
  };
  setTimeout(los, 0);
  return [kopf('Auslesen'), h('div.stapel', oben, balken, seite, kasten, liste), h('footer.unten', taste('Abbrechen', () => { verwirf = true; zurueck(); }, { 'data-t': 'abbrechen' }))];
}

export const zuPruefen = async () => (await alle('entwuerfe')).filter(e => !e.rezeptId && !verborgen.has(e.id)).sort((a, b) => a.erstellt - b.erstellt);
export const verwirfEntwurf = (e, text = 'Entwurf verworfen') => { verborgen.add(e.id); hinweis(text, { zurueck: async () => { verborgen.delete(e.id); await zeige(); }, danach: async () => { await loescheEntwurf(e.id); verborgen.delete(e.id); } }); };
// Rueckgaengig nach Teilen oder Zusammenlegen stellt die alten Entwuerfe ganz wieder her. Es gilt nur, bis jemand weiterarbeitet; sonst gingen neue Eingaben verloren.
let angebot = null; export const weitergearbeitet = () => { angebot?.ende(); angebot = null; };
export function bieteRueck(text, weg, her, ziel) {
  angebot = hinweis(text, { zurueck: async () => {
    angebot = null; await tauscheEntwuerfe(weg, her); const ort = pfad();
    if (!/^\/(entwurf|zuordnen|original)\//.test(ort) || ![...weg, ...her.map(e => e.id)].some(id => ort.includes(id))) return zeige();
    beimVerlassen(null); await gehe(ziel, true); } });
}
const zusammen = sicher(async (vorigerId, id) => {
  const a = await hole('entwuerfe', vorigerId), b = await hole('entwuerfe', id); if (!a || !b || verborgen.has(vorigerId) || verborgen.has(id)) return zeige();
  await tauscheEntwuerfe([id], [legeZusammen(a, b)]); await zeige(); bieteRueck(`Mit „${a.rezept.titel || 'Ohne Titel'}“ zusammengelegt`, [], [a, b], '/erkannt');
});
const verwirfFehler = i => { verborgen.add(i.id); hinweis(`${i.name} weggelassen`, { zurueck: async () => { verborgen.delete(i.id); await zeige(); }, danach: async () => { await loesche('importe', i.id); await raeumeAuf([i.dateiId]); verborgen.delete(i.id); } }); };
export async function erkannte() {
  const l = await zuPruefen(), kaputt = (await fehlerhafte()).filter(i => !verborgen.has(i.id));
  const zeile = (e, i) => { const n = e.rezept.offen.length, voriger = e.dateiId ? l.slice(0, i).findLast(x => x.dateiId === e.dateiId) : null; return h('div.rezept', h('button.auf', { type: 'button', 'data-t': 'entwurf', onclick: () => gehe('/entwurf/' + e.id) }, h('span.worte', h('b', e.rezept.titel || 'Ohne Titel'), h('small', e.quelle || 'Selbst eingetippt'), h('small', e.zuordnen ? 'Text zuordnen' : n ? `${zahlwort(n, 'Stelle', 'Stellen')} prüfen` : 'Nichts Auffälliges'))),
    symbolTaste('punkte', 'Menü', () => menue(e.rezept.titel || 'Ohne Titel', [...(voriger ? [['Mit vorigem zusammenlegen', () => zusammen(voriger.id, e.id)]] : []), ['Weglassen', async () => { verwirfEntwurf(e, 'Rezept weggelassen'); await zeige(); }]]), { 'data-t': 'zeilenmenue' })); };
  return [kopf(l.length ? `${zahlwort(l.length, 'Rezept', 'Rezepte')} prüfen` : 'Nichts mehr zu prüfen'), h('div.liste', l.map((e, i) => zeile(e, i)), kaputt.map(i => h('div.rezept', h('button.auf', { type: 'button', 'data-t': 'kaputt', onclick: () => gehe('/fehler/' + i.id) }, symbol('warn'), h('span.worte', h('b', i.name), h('small', 'Nicht lesbar'))))), !l.length && !kaputt.length ? h('div.leer', taste('Zu den Rezepten', () => gehe('/', true), {}, 'voll')) : null),
    l.length ? h('footer.unten', taste(l.length > 1 ? 'Nacheinander prüfen' : 'Prüfen', () => gehe(`/entwurf/${l[0].id}/${l.length}`), { 'data-t': 'nacheinander' }, 'voll')) : ''].filter(Boolean);
}
const GRUND = { schrift: 'Die Schrift wurde nicht erkannt. Vermutlich besteht die PDF nur aus Bildern.', passwort: 'Die PDF ist mit einem Passwort geschützt.', kaputt: 'Die Datei ist beschädigt oder hat ein anderes Format.' };
// Datei wird Original eines leeren Rezepts. Ohne den Teil zum PDF-Lesen bleibt die Seitenzahl offen (leere Liste = alle Seiten).
async function tippeAb(i) {
  const d = await hole('dateien', i.dateiId), r = leeresRezept(); let seiten = [];
  if (i.grund || await istDa('pdf')) { const { oeffnePdf, schliessePdf } = await import('../lesen.js'); await brauche('pdf'); const dok = await oeffnePdf(await d.blob.arrayBuffer()); seiten = Array.from({ length: dok.numPages }, (_, n) => n + 1); await schliessePdf(dok); }
  r.titel = ohneEndung(i.name); r.original = [{ dateiId: d.id, name: d.name, pruefsumme: d.pruefsumme, seiten }]; const e = neuerEntwurf(r, { dateiId: d.id, quelle: i.name, einzeln: true });
  await vorgang(['entwuerfe', 'importe'], 'readwrite', async s => { await s.entwuerfe.setze(e); await s.importe.loesche(i.id); }); await gehe('/entwurf/' + e.id, true);
}
export async function nichtLesbar(id) {
  const i = await hole('importe', id); if (!i || verborgen.has(id)) return erkannte();
  const feld = waehle(async f => { await nimmAn(f); await loesche('importe', id); await raeumeAuf([i.dateiId]); await gehe('/auslesen', true); });
  const weg = taste('Weglassen', async () => { verwirfFehler(i); if (pfad() === '/fehler/' + id) zurueck(); }, { 'data-t': 'weglassen' });
  const tippe = sicher(() => tippeAb(i));
  return [kopf('Nicht lesbar'), h('div.stapel', feld, h('h2', 'Hier konnte kein Rezept gelesen werden'), h('p', h('b', i.name)), h('p', GRUND[i.grund] ?? GRUND.kaputt),
    i.grund === 'schrift' ? [taste('Original ansehen', () => gehe('/original/importe/' + id)), taste('Selbst abtippen', tippe, { 'data-t': 'abtippen' }, 'voll')] : taste('Andere Datei wählen', () => feld.click(), {}, 'voll'), weg)];
}
