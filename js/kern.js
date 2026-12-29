// Bausteine der Oberflaeche: Elemente, Symbole, Hinweisleiste, Blaetter, Wege.
const NS = 'http://www.w3.org/2000/svg';
const PFADE = { lupe: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20.5 20.5', zurueck: 'M15 5l-7 7 7 7', weiter: 'M9 5l7 7-7 7', mal: 'M6 6l12 12M18 6L6 18', wieder: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5', stern: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z', punkte: 'M12 5.5v.01M12 12v.01M12 18.5v.01', topf: 'M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2.5 12.5H5M19 12.5h2.5M4 7h16M10 4h4', plus: 'M12 5v14M5 12h14', warn: 'M12 4L2.5 20h19zM12 10v4.5M12 17.2v.01', ton: 'M4 9.5v5h4l5 4v-13l-5 4zM16.5 9a4 4 0 0 1 0 6', tonAus: 'M4 9.5v5h4l5 4v-13l-5 4zM17 10l4 4M21 10l-4 4', haken: 'M5 12.5l4.5 4.5L19 7.5', einlesen: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 19.5h15', datei: 'M6 3h8l4 4v14H6zM14 3v4h4', mehr: 'M4 7h16M4 12h16M4 17h16' };
export function symbol(name, gross = 24) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', gross); s.setAttribute('height', gross); s.setAttribute('aria-hidden', 'true'); s.classList.add('symbol', 's-' + name); p.setAttribute('d', PFADE[name]); s.append(p); return s;
}
export function h(wahl, eig, ...kinder) {
  const [tag, ...kl] = wahl.split('.'), e = document.createElement(tag || 'div'); if (kl.length) e.className = kl.join(' ');
  if (eig instanceof Node || Array.isArray(eig) || typeof eig !== 'object') { kinder.unshift(eig); eig = null; }
  for (const [k, v] of Object.entries(eig ?? {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kinder.flat(3).filter(k => k !== null && k !== undefined && k !== false && k !== '')); return e;
}
export const taste = (text, onclick, eig = {}, art = '') => h('button' + (art ? '.' + art : ''), { type: 'button', onclick, ...eig }, text);
export const symbolTaste = (s, name, onclick, eig = {}) => h('button.nur', { type: 'button', 'aria-label': name, title: name, onclick, ...eig }, symbol(s));
export const zahlwort = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

// Hinweisleiste: hoechstens eine. "danach" laeuft, sobald Rueckgaengig nicht mehr moeglich ist.
let leiste = null;
export function hinweis(text, { zurueck, danach } = {}) {
  if (!zurueck && leiste?.nimm) return leiste.nimm(text); // Rueckgaengig bleibt moeglich
  const seit = performance.now(); leiste?.ende(); const e = h('div.hinweis', { role: 'status' }, h('span', text)); let offen = true;
  const zu = () => { offen = false; clearTimeout(uhr); e.remove(); if (leiste === ich) leiste = null; };
  const ich = { platz: () => { if (!zurueck && performance.now() - seit > 700) return ich.ende(); const u = document.querySelector('.unten, nav:not([hidden])'); e.classList.toggle('oben', !!document.querySelector('.kochen')); e.style.bottom = (u ? u.offsetHeight + 8 : 16) + 'px'; }, ende: () => { if (!offen) return; zu(); return Promise.resolve(danach?.()).catch(x => console.warn(x)); } };
  if (zurueck) ich.nimm = t => { e.firstChild.textContent = `${t} · ${text}`; };
  if (zurueck) e.append(taste('Rückgängig', async () => { if (!offen) return; zu(); try { await zurueck(); } catch (x) { melde(x); } }, { 'data-t': 'rueck' }));
  const uhr = setTimeout(ich.ende, 10000); leiste = ich; document.body.append(e); ich.platz(); return ich;
}
export const schliesseHinweis = () => leiste?.ende();
export function melde(e) { console.warn(e); hinweis(e?.name === 'QuotaExceededError' ? 'Der Speicher ist voll. Es wurde nichts verändert.' : 'Das hat nicht geklappt. Es wurde nichts verändert.'); }
export const sicher = fn => async (...a) => { try { return await fn(...a); } catch (e) { melde(e); } };

// Blatt: eigene Stufe im Verlauf, damit die Zurueck-Taste nur das Blatt schliesst.
let blattOffen = null;
export function blatt(titel, baue) {
  if (blattOffen) return Promise.resolve();
  return new Promise(ja => {
    let wert; const d = h('dialog.blatt', { 'aria-label': titel }), schliesse = w => { if (blattOffen !== ich || zu) return; zu = true; wert = w; history.back(); }; let zu = false; // Doppeltipp geht nur einmal zurueck
   
    const ich = { weg: () => { blattOffen = null; d.close(); d.remove(); ja(wert); } };
    d.append(h('div.blattkopf', h('h2', titel), symbolTaste('mal', 'Schließen', () => schliesse())), h('div.blattinhalt', baue(schliesse)));
    d.addEventListener('cancel', e => { e.preventDefault(); schliesse(); }); d.addEventListener('click', e => { if (e.target === d) schliesse(); });
    blattOffen = ich; document.body.append(d); history.pushState({ tiefe: tiefe() + 1 }, '', location.hash); d.showModal();
  });
}
export const menue = async (titel, eintraege) => { const n = await blatt(titel, zu => eintraege.map(([t], i) => taste(t, () => zu(i), { 'data-t': 'menue' + i }, 'zeile'))); if (n !== undefined) await eintraege[n][1](); };

// Wege
export const tiefe = () => history.state?.tiefe ?? 0;
export const pfad = () => location.hash.replace(/^#/, '') || '/';
let zeichne = () => {}, verlasse = null, marke = 0; const rollen = new Map();
export const beimVerlassen = fn => { verlasse = fn; };
async function wechsle(ziel) { const v = verlasse; verlasse = null; await v?.(ziel); }
const merkeRolle = () => rollen.set(tiefe() + letzter, scrollY); let letzter = '/';
export async function gehe(p, ersetze = false) {
  merkeRolle(); await wechsle(p); const t = tiefe() + (ersetze ? 0 : 1); rollen.delete(t + p);
  history[ersetze ? 'replaceState' : 'pushState']({ tiefe: t }, '', '#' + p); await zeige();
}
// Zum Startbildschirm, ohne alte Seiten im Verlauf zu lassen
export async function heim() { const t = tiefe(); if (t > 0) { await new Promise(ja => { heimkehr = ja; history.go(-t); }); } if (pfad() !== "/") await gehe("/", true); }
let heimkehr = null;
export const zurueck = () => tiefe() > 0 ? history.back() : gehe('/', true);
export async function zeige() { letzter = pfad(); const m = ++marke; await zeichne(letzter, () => m === marke); if (m === marke) leiste?.platz(); if (m === marke) scrollTo(0, rollen.get(tiefe() + letzter) ?? 0); }
export function beginne(fn) {
  zeichne = fn; history.scrollRestoration = 'manual'; if (!history.state) history.replaceState({ tiefe: 0 }, '', location.hash || '#/');
  addEventListener('popstate', async () => { if (blattOffen) return blattOffen.weg(); if (pfad() !== letzter) { await wechsle(pfad()); if (!heimkehr || pfad() === "/") await zeige(); } heimkehr?.(); heimkehr = null; });
  return zeige();
}
export const kopf = (titel, ...rechts) => h('header.kopf', symbolTaste('zurueck', 'Zurück', zurueck, { 'data-t': 'zurueck' }), h('h1', titel), ...rechts);

const adressen = new Map(); let hole = null; export const setzeDateiquelle = fn => { hole = fn; };
export function bildElement(id, klasse) { // laedt das Bild nach; ohne Bild ein Topf
  const e = h('div.' + klasse, symbol('topf', 32)); if (!id) return e;
  const setze = u => e.replaceChildren(h('img', { src: u, alt: '' }));
  if (adressen.has(id)) setze(adressen.get(id)); else hole(id).then(d => { if (!d) return; if (!adressen.has(id)) adressen.set(id, URL.createObjectURL(d.blob)); setze(adressen.get(id)); }, () => {});
  return e;
}
