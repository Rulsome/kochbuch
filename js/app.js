import { h, symbol, gehe, beginne, pfad, heim, tiefe, setzeDateiquelle, taste, zeige } from './kern.js';
import { hole } from './speicher.js';
import { rezepte, rezept, original } from './ansichten/sammlung.js';
import { importieren, auslesen, erkannte, nichtLesbar } from './ansichten/import.js';
import { kontrolle, zuordnen } from './ansichten/kontrolle.js';
import { kochen } from './ansichten/kochen.js';
import { suche } from './ansichten/suche.js';
import { mehr } from './ansichten/mehr.js';
import { sicherung } from './ansichten/sicherung.js';
import { richteEin, lage as teilLage } from './teile.js';
import { liesNach } from './einlesen.js';
setzeDateiquelle(id => hole('dateien', id));
const WEGE = { '': rezepte, suche, rezept, original, importieren, auslesen, erkannt: erkannte, fehler: nichtLesbar, entwurf: kontrolle, zuordnen, kochen, mehr, sicherung };
const haupt = document.querySelector('main'), leiste = document.querySelector('nav');
const TABS = [['/', 'topf', 'Rezepte'], ['/importieren', 'einlesen', 'Importieren'], ['/mehr', 'mehr', 'Mehr']];
leiste.append(...TABS.map(([p, s, t]) => h('button', { type: 'button', 'data-weg': p, onclick: () => { if (pfad() === p) return; if (p === '/') heim(); else gehe(p, tiefe() > 0); } }, symbol(s), h('span', t))));
beginne(async (p, aktuell) => {
  const [, name, ...rest] = p.split('/'), fn = WEGE[name] ?? rezepte, tab = TABS.some(t => t[0] === p);
  const warten = setTimeout(() => { if (aktuell()) haupt.replaceChildren(h('div.platzhalter', { 'aria-label': 'Wird geladen' }, h('i'), h('i'), h('i'))); }, 300);
  let inhalt;
  try { inhalt = await fn(...rest.map(decodeURIComponent)); }
  catch (e) { console.warn(e); inhalt = h('div.leer', h('p', name ? 'Das konnte nicht geladen werden.' : 'Die Rezepte konnten nicht geladen werden.'), taste('Erneut versuchen', () => zeige())); }
  clearTimeout(warten); if (!aktuell()) return;
  leiste.hidden = !tab; document.body.classList.toggle('mitleiste', tab); for (const b of leiste.children) b.toggleAttribute('aria-current', b.dataset.weg === p);
  document.body.dataset.ansicht = name || 'rezepte'; haupt.replaceChildren(...[inhalt].flat());
});
// Fehlte beim Import ein Baustein, geht es nach dem Laden von selbst weiter.
teilLage.addEventListener('bereit', async () => { if (pfad().startsWith('/auslesen')) return; try { if (await liesNach() && pfad() === '/') zeige(); } catch (e) { console.warn(e); } });
richteEin();
