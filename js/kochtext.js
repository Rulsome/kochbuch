// Was im Kochmodus gezeigt und gesagt wird. Ohne Oberflaeche.
import { sprichMenge, sprichText, reihe, zeigeMenge } from './mengen.js';
const unklar = (r, z) => r.offen.some(o => o.ort === 'zutat' && o.id === z.id && /^(Menge|Einheit) unklar$/.test(o.grund));
const zutat = (r, id) => r.zutaten.find(z => z.id === id);
// Eine genannte Teilmenge ("100 g") ist eine Zahl, auch wenn die Gesamtmenge eine Spanne ist.
export const fuerSchritt = (z, s, x) => z.mengeBis && x.anteil !== null && x.anteil !== 1 && (x.genau || x.imText) ? { ...z, mengeBis: null } : z;
export const zeigeZutat = (z, anteil = 1) => anteil === null ? (z.menge === null ? z.name : `${z.name}, insgesamt ${zeigeMenge(z)} ${z.einheit}`.trim()) : [zeigeMenge(z, anteil), z.menge === null ? '' : z.einheit, z.name].filter(Boolean).join(' ');
export const mengenZeilen = (r, s) => s.zutaten.map(x => { const z = zutat(r, x.zutatId); return unklar(r, z) ? `${z.name} (Menge unklar)` : zeigeZutat(fuerSchritt(z, s, x), x.anteil); });
export const ohneSchritt = r => { const da = new Set(r.schritte.flatMap(s => s.zutaten.map(x => x.zutatId))); return r.zutaten.filter(z => !da.has(z.id)); };
const sag = (r, z, anteil) => unklar(r, z) ? `${z.name}, Menge unklar` : sprichMenge(z, anteil);
const punkt = t => /[.!?:]$/.test(t) ? t : t + '.';
export function schrittAnsage(r, i) {
  const s = r.schritte[i], n = s.zutaten.filter(x => !x.imText || unklar(r, zutat(r, x.zutatId))).map(x => sag(r, fuerSchritt(zutat(r, x.zutatId), s, x), x.anteil));
  return `${i === r.schritte.length - 1 ? 'Letzter Schritt. ' : ''}Schritt ${i + 1}. ${n.length ? `Du brauchst: ${reihe(n)}. ` : ''}${punkt(sprichText(s.text))}`;
}
export function startAnsage(r) {
  const p = r.portionen, n = r.schritte.length, o = ohneSchritt(r);
  return `${r.titel}${p ? `, ${p === 1 ? 'eine Portion' : p + ' Portionen'}` : ''}, ${n === 1 ? 'ein Schritt' : n + ' Schritte'}. ${o.length ? `Keinem Schritt zugeordnet: ${reihe(o.map(z => sag(r, z, 1)))}. ` : ''}${schrittAnsage(r, 0)}`;
}
export const SCHLUSS = 'Das war der letzte Schritt. Guten Appetit!';
