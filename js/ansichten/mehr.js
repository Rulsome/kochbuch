import { h, taste, symbol, beimVerlassen, gehe } from '../kern.js';
import { wert, setze } from '../speicher.js';
import { TEILE, stand, lage, zustandText, brauche, istDa, kernBereit } from '../teile.js';
import { sprich } from '../ansage.js';
import { letzteText } from './sicherung.js';
export const OHNE_STIMME = 'Auf diesem Handy fehlt eine deutsche Stimme.', SO_GEHTS = 'Android-Einstellungen öffnen, nach „Sprachausgabe“ suchen, Deutsch herunterladen, App neu öffnen.';
export async function mehr() {
  const an = await wert('ansage', true), info = h('p.neben', { role: 'status' });
  const schalter = h('input', { type: 'checkbox', role: 'switch', checked: an, onchange: e => setze('werte', e.target.checked, 'ansage') });
  const summe = h('p', { 'data-t': 'offline' }), teile = h('div'); let bereit = false;
  const male = async () => {
    bereit ||= await kernBereit(); const da = {}; for (const k in TEILE) da[k] = stand[k].zustand === 'bereit' || await istDa(k);
    summe.textContent = bereit && Object.values(da).every(Boolean) ? 'Alles geladen. Die App geht jetzt ganz ohne Internet.' : 'Noch nicht alles geladen. Lass die App mit Internet kurz offen.';
    teile.replaceChildren(...Object.keys(TEILE).map(k => { const z = stand[k].zustand, s = !da[k] && ['offline', 'fehler', 'voll'].includes(z); return h('div.datei', symbol(da[k] ? 'haken' : s ? 'warn' : 'einlesen'), h('span.teilzeile', h('b', TEILE[k].name), h('small', da[k] ? 'Bereit' : zustandText(k)), !da[k] && z === 'laedt' ? h('progress', { max: TEILE[k].bytes, value: stand[k].geladen, 'aria-label': 'Fortschritt' }) : ''), s ? taste('Erneut versuchen', () => brauche(k).catch(() => {}), { 'data-t': 'nochmal' }) : ''); }));
  };
  lage.addEventListener('neu', male); beimVerlassen(() => lage.removeEventListener('neu', male)); await male();
  return [h('h1.start', 'Mehr'), h('div.stapel', h('button.zeile', { type: 'button', 'data-t': 'sicherung', onclick: () => gehe('/sicherung') }, h('span.teilzeile', h('b', 'Sicherung'), h('br'), h('small', await letzteText())), symbol('weiter')), h('label.zeile.schalter', h('span', 'Ansage'), schalter),
    taste('Ansage anhören', async () => { info.textContent = ''; const e = await sprich('So klingt die Ansage beim Kochen.'); info.textContent = e === 'keine Stimme' ? `${OHNE_STIMME} ${SO_GEHTS}` : e === 'kein Ton' ? 'Die Ansage geht gerade nicht.' : 'Nichts gehört? Medienlautstärke und Bluetooth prüfen.'; }, { 'data-t': 'anhoeren' }, 'zeile'), info, h('h2', 'Ohne Internet nutzbar'), summe, teile, h('p.neben', 'Kochbuch, Fassung 0.4'))];
}
