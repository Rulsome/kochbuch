import { h, taste, symbol, symbolTaste, zurueck } from '../kern.js';
import { alle, wert } from '../speicher.js';
import { baueIndex, marke, vorschlaege, suche as finde, fundZeilen } from '../suche.js';
import { verborgen, rezeptZeile } from './sammlung.js';
let marken = [], text = ''; // bleibt beim Zurueckkommen aus einem Rezept erhalten
export const leereSuche = () => { marken = []; text = ''; };
export async function suche() {
  const da = (await alle('rezepte')).filter(r => !verborgen.has(r.id)), index = baueIndex(da), zuletzt = (await wert('zuletzt', [])).map(id => da.find(r => r.id === id)).filter(Boolean).slice(0, 5);
  const feld = h('input', { value: text, 'aria-label': 'Suchen', 'data-t': 'suchfeld', placeholder: 'Name, Tag oder Zutaten', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'search' });
  const oben = h('div.marken'), ideen = h('div.marken'), treffer = h('div.liste', { 'data-t': 'treffer' }), zahl = h('p.neben', { role: 'status', 'data-t': 'zahl' });
  const dazu = m => { if (m && !marken.some(x => x.art === m.art && x.wert.toLowerCase() === m.wert.toLowerCase())) marken.push(m); };
  const nimm = m => { dazu(m); feld.value = text = ''; male(); feld.focus(); };
  const male = () => {
    oben.replaceChildren(...marken.map(m => h('button.marke', { type: 'button', 'data-t': 'marke', 'aria-label': `${m.wert} entfernen`, onclick: () => { marken = marken.filter(x => x !== m); male(); } }, m.art === 'text' ? `„${m.wert}“` : m.wert, symbol('mal', 16))));
    const leer = !marken.length && !text.trim(), v = leer ? index.tags.slice(0, 12).map(t => ({ art: 'tag', wert: t.name })) : vorschlaege(index, text, marken);
    ideen.replaceChildren(...v.map(m => h('button.marke.matt', { type: 'button', 'data-t': 'idee', onclick: () => nimm(m) }, symbol('plus', 16), `${m.art === 'zutat' ? 'Zutat' : 'Tag'}: ${m.wert}`)));
    if (leer) { zahl.textContent = ''; return treffer.replaceChildren(...(zuletzt.length ? [h('h2', 'Zuletzt geöffnet'), ...zuletzt.map(r => rezeptZeile(r))] : [])); }
    const l = finde(index, marken, text); zahl.textContent = l.length ? `${l.length} ${l.length === 1 ? 'Rezept' : 'Rezepte'}` : '';
    treffer.replaceChildren(...(l.length ? l.map(x => rezeptZeile(x.r, fundZeilen(x))) : [h('div.leer', h('p', 'Nichts gefunden. Nimm einen Begriff weg.'), taste('Suche leeren', () => { leereSuche(); feld.value = ''; male(); feld.focus(); }, { 'data-t': 'leeren' }))]));
  };
  feld.addEventListener('input', () => { const teile = feld.value.split(/[,;]/); if (teile.length > 1) { const rest = teile.pop().trimStart(); teile.forEach(t => dazu(marke(index, t))); feld.value = rest; } text = feld.value; male(); });
  feld.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); if (text.trim()) { dazu(marke(index, text)); feld.value = text = ''; male(); } feld.blur(); }); // Tastatur weg, Treffer sichtbar
  male(); if (!marken.length && !text) setTimeout(() => feld.focus(), 0);
  return [h('header.kopf.suchkopf', symbolTaste('zurueck', 'Zurück', zurueck, { 'data-t': 'zurueck' }), h('h1.nurvorlesen', 'Suche'), feld), h('div.stapel', oben, ideen, zahl), treffer];
}
