import { h, taste, symbol, symbolTaste, kopf, gehe, zurueck, beimVerlassen } from '../kern.js';
import { hole, setze, loesche, wert } from '../speicher.js';
import { mengenZeilen, schrittAnsage, startAnsage, ohneSchritt, zeigeZutat, SCHLUSS } from '../kochtext.js';
import { sprich, still } from '../ansage.js';
import { gemerkt } from './sammlung.js';
import { OHNE_STIMME, SO_GEHTS } from './mehr.js';
export async function kochen(id) {
  const r = await hole('rezepte', id); if (!r?.schritte.length) return [kopf('Kochen'), h('div.leer', h('p', 'Zum Kochen fehlen die Schritte.'))];
  const n = r.schritte.length; let nr = Math.min(await gemerkt(id), n - 1), an = await wert('ansage', true), sperre = 0, stumm = 0, wach = null, zu = false;
  const zahl = h('h1.zahl', { 'aria-live': 'polite' }), streifen = h('div.streifen', { hidden: true, role: 'status' }), wachstreifen = h('div.streifen', { hidden: true }), text = h('div.schritt', { tabindex: 0 }), pfeil = h('div.pfeil', { hidden: true }, symbol('zurueck'));
  const zeigeStreifen = (t, ...mehr) => { streifen.hidden = !t; streifen.replaceChildren(...(t ? [h('span', t), ...mehr] : [])); };
  const sag = async t => {
    if (!an) return still(); const e = await sprich(t); if (zu || e === 'abgebrochen') return;
    if (e === 'laeuft') { stumm = 0; zeigeStreifen(''); }
    else if (e === 'keine Stimme') zeigeStreifen(OHNE_STIMME, taste('So geht’s', ev => ev.target.replaceWith(h('span', SO_GEHTS))));
    else zeigeStreifen(stumm++ ? 'Die Ansage geht gerade nicht. Lies den Schritt hier mit.' : 'Kein Ton. Tippe auf Wiederholen.');
  };
  const ansage = start => nr === n ? SCHLUSS : start && nr === 0 ? startAnsage(r) : schrittAnsage(r, nr);
  const rollt = () => { pfeil.hidden = text.scrollTop + text.clientHeight >= text.scrollHeight - 8; };
  const male = () => {
    const ende = nr === n; zahl.textContent = ende ? 'Fertig' : `Schritt ${nr + 1} von ${n}`; const m = ende ? [] : mengenZeilen(r, r.schritte[nr]), rest = nr === 0 ? ohneSchritt(r) : [];
    text.replaceChildren(...(ende ? [h('p.schluss', 'Guten Appetit!')] : [m.length ? h('div.mengen', m.map(x => h('div', x))) : '', h('p', r.schritte[nr].text), rest.length ? h('p.rest', 'Keinem Schritt zugeordnet: ' + rest.map(z => zeigeZutat(z)).join(', ')) : ''].filter(Boolean)));
    weiter.lastChild.textContent = ende ? 'Beenden' : nr === n - 1 ? 'Fertig' : 'Weiter'; vor.classList.toggle('matt', nr === 0); text.scrollTop = 0; requestAnimationFrame(rollt);
    (ende ? loesche('werte', 'schritt:' + id) : setze('werte', { nr, zeit: Date.now() }, 'schritt:' + id)).catch(e => console.warn(e));
  };
  const druck = fn => () => { const j = performance.now(); if (j - sperre < 300) return; sperre = j; fn(); };
  const t = (kl, s, name, gross, fn, d) => h('button.' + kl, { type: 'button', 'data-t': d, onclick: druck(fn) }, symbol(s, gross), h('span', name));
  const vor = t('koch', 'zurueck', 'Zurück', 32, () => { if (nr === 0) return sag('Das ist der erste Schritt.'); nr--; male(); sag(ansage()); }, 'vor');
  const wieder = t('koch', 'wieder', 'Wiederholen', 32, () => sag(ansage()), 'wieder');
  const weiter = t('koch.voll.weiter', 'weiter', 'Weiter', 40, () => { if (nr === n) return zurueck(); nr++; male(); sag(ansage()); }, 'weiter');
  const ton = symbolTaste('ton', 'Ansage', async () => { an = !an; tonBild(); if (!an) { still(); zeigeStreifen(''); } else sag(ansage()); await setze('werte', an, 'ansage'); }, { 'data-t': 'ton' });
  const tonBild = () => { ton.replaceChildren(symbol(an ? 'ton' : 'tonAus')); ton.setAttribute('aria-pressed', an); };
  const wache = async () => { try { wach = await navigator.wakeLock.request('screen'); if (zu) wach.release(); wachstreifen.hidden = true; } catch { if (!document.hidden) { wachstreifen.textContent = 'Der Bildschirm kann ausgehen. Stell die Anzeigedauer im Handy höher.'; wachstreifen.hidden = false; } } };
  const sicht = () => { if (document.hidden) still(); else wache(); };
  document.addEventListener('visibilitychange', sicht); addEventListener('resize', rollt); text.addEventListener('scroll', rollt);
  beimVerlassen(() => { zu = true; still(); wach?.release().catch(() => {}); document.removeEventListener('visibilitychange', sicht); removeEventListener('resize', rollt); });
  tonBild(); male(); wache(); setTimeout(() => { if (!zu) sag(ansage(true)); }, 0);
  return h('section.kochen', h('header.kochkopf', symbolTaste('mal', 'Beenden', zurueck, { 'data-t': 'beenden' }), zahl, ton), h('div.kochmitte', streifen, wachstreifen, h('div.schrittrahmen', text, pfeil)), h('div.kochtasten', vor, wieder, weiter));
}
