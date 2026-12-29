import { h, taste, symbol, symbolTaste, gehe, zeige, kopf, zurueck, hinweis, menue, bildElement, zahlwort, sicher, beimVerlassen } from '../kern.js';
import { alle, hole, setze, wert, loesche, loescheRezept, vorgang } from '../speicher.js';
import { neuerEntwurf, nameMitZusatz } from '../entwurf.js';
import { zeigeMenge } from '../mengen.js';
import { wartende, fehlerhafte } from '../einlesen.js';
import { leereSuche } from "./suche.js";
import { brauche, TeilFehlt } from '../teile.js';
import { oeffnePdf, schliessePdf, maleSeite } from '../lesen.js';
export const verborgen = new Set(); // geloescht, aber noch rueckgaengig machbar
let filter = new Set(), gesperrtBis = 0;
export const sperreKochen = () => { gesperrtBis = performance.now() + 900; }; // zweiter Tipp eines Doppeltipps auf „Speichern“
const sternTaste = r => { const b = symbolTaste('stern', 'Favorit', sicher(async e => { e.stopPropagation();
  r.favorit = await vorgang(['rezepte'], 'readwrite', async s => { const x = await s.rezepte.hole(r.id); x.favorit = !x.favorit; await s.rezepte.setze(x); return x.favorit; }); b.setAttribute('aria-pressed', r.favorit); }), { 'aria-pressed': String(r.favorit), 'data-t': 'stern' }); return b; };

export const rezeptZeile = (r, zusatz = []) => h("div.rezept", h("button.auf", { type: "button", "data-t": "rezept", onclick: () => gehe("/rezept/" + r.id) }, bildElement(r.bildId, "klein"), h("span.worte", h("b", r.titel), r.tags.length ? h("small", r.tags.slice(0, 2).join(" · ")) : null, zusatz.map(t => h("small.fund", t)))), sternTaste(r));
export async function rezepte() {
  const [liste, ent, warten, kaputt] = await Promise.all([alle('rezepte'), alle('entwuerfe'), wartende(), fehlerhafte()]);
  const da = liste.filter(r => !verborgen.has(r.id)).sort((a, b) => b.erstellt.localeCompare(a.erstellt)), pruefen = ent.filter(e => !e.rezeptId && !verborgen.has(e.id));
  const zahl = new Map(); for (const r of da) for (const t of r.tags) zahl.set(t, (zahl.get(t) ?? 0) + 1);
  const tags = [...zahl].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de')).map(t => t[0]);
  filter = new Set([...filter].filter(f => f === '*' || zahl.has(f)));
  const inhalt = h('div.liste');
  const male = () => { const t = da.filter(r => [...filter].every(f => f === '*' ? r.favorit : r.tags.includes(f)));
    inhalt.replaceChildren(...(t.length ? t.map(r => rezeptZeile(r)) : [h('div.leer', h('p', 'Kein Rezept passt zu diesen Filtern.'), taste('Filter aufheben', () => { filter.clear(); zeige(); }))])); };
  const knopf = (f, name) => { const b = h('button.filter', { type: 'button', 'aria-pressed': String(filter.has(f)), onclick: () => { filter.has(f) ? filter.delete(f) : filter.add(f); b.setAttribute('aria-pressed', filter.has(f)); male(); } }, symbol('haken', 18), name); return b; };
  const reste = [warten.length ? taste(`${zahlwort(warten.length, 'Datei wartet', 'Dateien warten')} aufs Auslesen`, () => gehe('/auslesen'), {}, 'offenzeile') : null,
    pruefen.length ? taste(`${zahlwort(pruefen.length, 'Rezept', 'Rezepte')} noch prüfen`, () => gehe('/erkannt'), { 'data-t': 'pruefen' }, 'offenzeile') : null,
    !pruefen.length && kaputt.length ? taste(`${zahlwort(kaputt.length, 'Datei', 'Dateien')} nicht lesbar`, () => gehe('/erkannt'), {}, 'offenzeile') : null];
  if (da.length) male(); else inhalt.append(h('div.leer', symbol('topf', 72), h('p', 'Noch keine Rezepte. Hol dein erstes aus einer PDF.'), taste('Importieren', () => gehe('/importieren'), {}, 'voll')));
  return [h("h1.start", "Rezepte"), da.length ? h("button.suchzeile", { type: "button", "data-t": "suche", onclick: () => { leereSuche(); gehe("/suche"); } }, symbol("lupe"), "Name, Tag oder Zutaten") : "", ...reste.filter(Boolean), da.length ? h('div.filterreihe', knopf('*', 'Favoriten'), tags.map(t => knopf(t, t))) : '', inhalt].filter(Boolean);
}

export const gemerkt = async id => { const m = await wert('schritt:' + id); return m && Date.now() - m.zeit < 12 * 3600e3 ? m.nr : 0; };
export async function bearbeite(id, stelle = '') {
  const e = (await alle('entwuerfe')).find(e => e.rezeptId === id && !verborgen.has(e.id)); if (e) return gehe(`/entwurf/${e.id}/0/${stelle}`);
  const n = neuerEntwurf(await hole('rezepte', id), { rezeptId: id }); await setze('entwuerfe', n); return gehe(`/entwurf/${n.id}/0/${stelle}`);
}
export const zutatenListe = r => { const l = []; let g = ''; for (const z of r.zutaten) { if ((z.gruppe ?? '') !== g) { g = z.gruppe ?? ''; if (g) l.push(h('h3', g)); } l.push(h('div.zutat', h('b', [zeigeMenge(z), z.einheit].filter(Boolean).join(' ')), h('span', nameMitZusatz(z)))); } return l; };
export async function rezept(id) {
  const r = await hole('rezepte', id); if (!r || verborgen.has(id)) return [kopf('Rezept'), h('div.leer', h('p', 'Dieses Rezept gibt es nicht mehr.'))];
  vorgang(["werte"], "readwrite", async s => s.werte.setze([id, ...((await s.werte.hole("zuletzt")) ?? []).filter(x => x !== id)].slice(0, 20), "zuletzt")).catch(e => console.warn(e));
  let nr = await gemerkt(id); if (nr >= r.schritte.length) nr = 0;
  const weg = async () => { verborgen.add(id); await zurueck(); hinweis(`${r.titel} gelöscht`, { zurueck: async () => { verborgen.delete(id); await zeige(); }, danach: async () => { await loescheRezept(id); await loesche('werte', 'schritt:' + id); verborgen.delete(id); } }); };
  const n = r.original.reduce((s, o) => s + o.seiten.length, 0), kannKochen = r.schritte.length > 0;
  return [kopf('', sternTaste(r), symbolTaste('punkte', 'Menü', () => menue(r.titel, [['Bearbeiten', () => bearbeite(id)], ['Löschen', weg]]), { 'data-t': 'menue' })),
    h('article.rezeptseite', r.bildId ? bildElement(r.bildId, 'gross') : '', h('h1.titel', r.titel), r.portionen ? h('p', zahlwort(r.portionen, 'Portion', 'Portionen')) : '', r.tags.length ? h('p.neben', r.tags.join(' · ')) : '',
      r.offen.length ? h('button.warnkasten', { type: 'button', 'data-t': 'offen', onclick: sicher(() => bearbeite(id, 'offen')) }, symbol('warn'), h('span', `Bitte prüfen: ${zahlwort(r.offen.length, 'Stelle', 'Stellen')}`)) : '',
      h('h2', 'Zutaten'), r.zutaten.length ? zutatenListe(r) : h('p.neben', 'Keine Zutaten eingetragen.'), h('h2', 'Zubereitung'), r.schritte.length ? h('ol', r.schritte.map(s => h('li', s.text))) : h('p.neben', 'Keine Schritte eingetragen.'),
      r.original.length ? taste(n ? `Original ansehen (${zahlwort(n, 'Seite', 'Seiten')})` : 'Original ansehen', () => gehe('/original/rezepte/' + id), { 'data-t': 'original' }) : ''),
    h('footer.unten', nr ? taste('Von vorn beginnen', async () => { await loesche('werte', 'schritt:' + id); gehe('/kochen/' + id); }) : '', kannKochen ? '' : h('p', 'Zum Kochen fehlen die Schritte.'),
      taste(nr ? `Weiterkochen ab Schritt ${nr + 1}` : 'Kochen', () => { if (performance.now() > gesperrtBis) gehe('/kochen/' + id); }, { 'data-t': 'kochen', disabled: !kannKochen }, 'voll'), kannKochen ? '' : taste('Schritte ergänzen', sicher(() => bearbeite(id))))];
}

export async function original(art, id) {
  const x = await hole(art, id), l = (art === 'entwuerfe' ? x?.rezept : x)?.original ?? (x?.dateiId ? [{ dateiId: x.dateiId, seiten: [] }] : []);
  const k = kopf('Original'), flaeche = h('div.seiten'); let pdf = [], fort = false;
  const waechter = new IntersectionObserver(es => { for (const e of es) { const s = e.target; if (!e.isIntersecting) { s.replaceChildren(); continue; }
    maleSeite(s.dok, s.nr, Math.min(1600, innerWidth * 2)).then(c => { if (!fort) s.replaceChildren(c); }, f => { if (!fort) (console.warn(f), s.replaceChildren(h('p', 'Diese Seite lässt sich nicht anzeigen.'))); }); } }, { rootMargin: '600px' });
  const mitte = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) k.querySelector('h1').textContent = `Seite ${e.target.nr} von ${e.target.von}`; }, { rootMargin: '-45% 0px -45% 0px' });
  const ende = () => { fort = true; waechter.disconnect(); mitte.disconnect(); pdf.forEach(d => schliessePdf(d)); };
  beimVerlassen(ende);
  try { if (l.length) await brauche('pdf'); }
  catch (e) { if (!(e instanceof TeilFehlt)) throw e; return [k, h('div.leer', { 'data-t': 'teilFehlt' }, h('p', 'Die PDF kann erst angezeigt werden, wenn die App einmal Internet hatte.'), taste('Erneut versuchen', () => zeige()))]; }
  for (const o of l) { try { const d = await hole('dateien', o.dateiId), dok = await oeffnePdf(await d.blob.arrayBuffer()); pdf.push(dok); const f = (await dok.getPage(1)).getViewport({ scale: 1 });
    for (const n of o.seiten?.length ? o.seiten : Array.from({ length: dok.numPages }, (_, i) => i + 1)) { const s = h('div.seite', { style: `aspect-ratio:${f.width}/${f.height}` }); Object.assign(s, { dok, nr: n, von: dok.numPages }); flaeche.append(s); waechter.observe(s); mitte.observe(s); }
  } catch (e) { console.warn(e); flaeche.append(h('p.leer', 'Diese Datei lässt sich nicht anzeigen.')); } }
  return [k, flaeche];
}
