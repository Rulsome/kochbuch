// Suche nach Name, Tags und Zutaten. Ohne Oberflaeche.
import { stamm as wortstamm, umlautfrei, kopfwort, zeigeMenge } from './mengen.js';
import { nameMitZusatz } from './entwurf.js';
const ohneAkzent = t => t.normalize('NFD').replace(/(?![\u0308])\p{M}/gu, '').normalize('NFC'), stamm = w => wortstamm(ohneAkzent(w)); // "Crème" wie "Creme", Umlaute bleiben fuer den Wortstamm
export const norm = t => ohneAkzent(umlautfrei(t.toLowerCase().replace(/ß/g, 'ss')));
const worteVon = t => t.match(/[\p{L}\d]+/gu) ?? [];
// Immer im Haus: Zeilen, in denen nichts anderes steht, werden nicht genannt. Jedes unbekannte Wort zaehlt als andere Zutat.
const IMMER = /^((meer|stein|speise|koch|jod|tafel)?salz|pfeff(er)?|(leitungs|koch|salz)?wass(er)?)$/; // auf Wortstaemme
const WUERZE = /^(\d+|und|oder|etwas|ca|nach|aus|der|muhle|fein|grob|frisch|schwarz|weiss|bunt|heiss|lauwarm|kochend|warm|kalt|gemahlen)(e[rnms]?)?$/;
const ANLASS = /(^|\s)(zu[mr]\s+\p{L}+|nach\s+(geschmack|belieben|bedarf))/gu;
const nurImmer = z => { const w = worteVon(norm(nameMitZusatz(z)).replace(ANLASS, ' ')); return w.some(x => IMMER.test(stamm(x))) && w.every(x => IMMER.test(stamm(x)) || WUERZE.test(x)); };
// Tragen den Namen einer anderen Zutat, sind aber etwas anderes.
const EIGEN = /^(kokos|butter|kondens|mandel|hafer|soja)milch|^(erdnuss|kakao|mandel)butt|^suss?kartoffel|^(vanille|puder|gelier)zuck|^fruhlingszwiebel|^muskatnuss|^(knob|bar|schnitt)lauch|^granatapf|^meerrettich|^bohnenkraut|^kichererb|^schwein|^ei(s|weiss|gelb)$|^(schmelz|frisch)kas/;
const STUECK = /(zeh|knoll|schot|stang|blatt|zweig|scheib|wurfel|kern|brustfilet|filet|brust|keul|schenkel)$/; // Knoblauchzehe -> Knoblauch
const kopf = name => stamm(kopfwort(name));
// "muesli" -> "musli"; nur als zweiter Versuch, sonst wuerde aus "sauer" "saur"
const umschrift = t => norm(t).replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');
// Alle Zutaten einer Zeile. Erst trennen, dann den Zweck abschneiden: "Butter zum Braten und 2 Eier" sind zwei.
const ZWECK = /(^|\s+)(zum|zur|für|nach (geschmack|belieben|bedarf))(\s.*|$)/i, TRENNER = /[,;&+\/]|(?:^|\s+)(?:und|sowie|oder)\s+/;
const namenIn = z => [...z.name.split(TRENNER), ...(z.zusatz ?? '').split(TRENNER).filter(t => /^\s*([\d.,½¼¾]+\s+)?[A-ZÄÖÜ][\p{L}-]*\s*$/u.test(t))].map(t => kopfwort(t.replace(ZWECK, '').trim())).filter(n => /\p{L}{2}/u.test(n));
// Vorgabe 3 des CEO (Lauf 4): Gefunden ist jede Zeile, in deren Wortlaut der Begriff steht, auch mitten im Wort. Ein Begriff aus zwei Buchstaben ("Ei", "Öl") nur am Wortanfang oder -ende; "Eier" findet "Ei" als ganzes Wort.
const formen = w => { const l = [...new Set([norm(w), stamm(w), umschrift(w), stamm(umschrift(w))])]; return { lang: l.filter(b => b.length > 2), kurz: l.find(b => b.length === 2), getippt: norm(w).length === 2 || umschrift(w).length === 2, staemme: [stamm(w), stamm(umschrift(w))] }; };
const steckt = (z, f) => f.lang.some(b => z.text.includes(b)) || !!f.kurz && (z.staemme.includes(f.kurz) || f.getippt && [...z.worte, ...z.staemme].some(x => x.startsWith(f.kurz) || x.endsWith(f.kurz)));
const zerlegt = begriff => worteVon(begriff).map(formen), woertlich = (z, worte) => worte.length > 0 && worte.every(f => steckt(z, f));
// Dieselbe Zutat: steht vor Treffern, in denen der Begriff nur in einem anderen Wort steckt (Lauch in Knoblauch). Ob es genau dieselbe Zutat ist, sieht der Nutzer am Wortlaut der Zeile.
export function gleicheZutat(begriff, zutat) { // beides Wortstaemme
  if (begriff === zutat || STUECK.test(zutat) && [zutat.replace(STUECK, ''), stamm(zutat.replace(STUECK, ''))].includes(begriff)) return true;
  return (begriff.length > 3 || begriff === 'ol' || begriff === 'kas') && zutat.endsWith(begriff) && !EIGEN.test(zutat); // Zwiebel -> Gemüsezwiebel
}
export function baueIndex(rezepte) {
  const zutaten = new Map(), tags = new Map();
  const eintraege = rezepte.map(r => {
    const zeilen = r.zutaten.map(z => ({ namen: namenIn(z).map(n => ({ n, s: stamm(n) })).filter(x => x.s), voll: [zeigeMenge(z), z.menge === null ? '' : z.einheit, nameMitZusatz(z)].filter(Boolean).join(' '), kurz: nameMitZusatz(z), text: norm(nameMitZusatz(z)), worte: worteVon(norm(nameMitZusatz(z))), staemme: worteVon(nameMitZusatz(z)).map(stamm), immer: nurImmer(z) }));
    for (const [s, n] of new Map(zeilen.flatMap(z => z.namen.map(x => [x.s, x.n])))) { const e = zutaten.get(s) ?? { stamm: s, zahl: 0, namen: new Map() }; e.zahl++; e.namen.set(n, (e.namen.get(n) ?? 0) + 1); zutaten.set(s, e); }
    for (const t of r.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
    const feld = t => ({ text: norm(t), staemme: new Set(worteVon(t).map(stamm)) });
    return { r, zeilen, titel: feld(r.titel), tags: r.tags.map(norm), tagfeld: feld(r.tags.join(' ')), zutatfeld: feld(r.zutaten.map(nameMitZusatz).join(' ')) };
  });
  const oft = (a, b) => b.zahl - a.zahl || a.name.localeCompare(b.name, 'de');
  return { eintraege, zeilen: [...new Map(eintraege.flatMap(e => e.zeilen.map(z => [z.text, z]))).values()], zutaten: [...zutaten.values()].map(e => ({ stamm: e.stamm, zahl: e.zahl, name: [...e.namen].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0] })).sort(oft), tags: [...tags].map(([name, zahl]) => ({ name, zahl })).sort(oft) };
}
const alsName = (index, wort) => { const s = kopf(wort); return s.length > 1 && index.zutaten.some(z => gleicheZutat(s, z.stamm)); };
const kennt = (index, wort) => { if (alsName(index, wort)) return true; const w = zerlegt(wort); return index.zeilen.some(z => woertlich(z, w)); };
// Komma oder Eingabetaste: bekannte Zutat, sonst bekannter Tag, sonst im Wortlaut einer Zutatenzeile, sonst Text im Namen.
export function marke(index, text) {
  const wert = text.replace(/\s+/g, ' ').trim(); if (!wert) return null;
  const gross = wert[0].toUpperCase() + wert.slice(1), u = umschrift(wert), zutat = { art: 'zutat', wert: gross };
  if (alsName(index, wert)) return zutat;
  if (u !== norm(wert) && alsName(index, u)) return { art: 'zutat', wert: (index.zutaten.find(z => z.stamm === kopf(u)) ?? index.zutaten.find(z => gleicheZutat(kopf(u), z.stamm))).name };
  const t = index.tags.find(t => norm(t.name) === norm(wert) || stamm(t.name) === stamm(wert)); if (t) return { art: 'tag', wert: t.name };
  if (kennt(index, wert)) return zutat;
  return worteVon(wert).length ? { art: 'text', wert } : null;
}
const inFeld = (f, w) => f.text.includes(norm(w)) || f.staemme.has(stamm(w)) || f.text.includes(umschrift(w));
const imNamen = (e, wert) => { const w = worteVon(wert); return w.length > 0 && w.every(x => [e.titel, e.tagfeld].some(f => x.length > 2 ? inFeld(f, x) : f.staemme.has(stamm(x)))); };
export function vorschlaege(index, text, marken = [], hoechstens = 6) {
  const t = norm(text.trim()), u = umschrift(text.trim()); if (!t) return []; const da = new Set(marken.map(m => m.art + '|' + (m.art === 'zutat' ? kopf(m.wert) : norm(m.wert))));
  const passend = (l, name, schluessel) => l.filter(x => (norm(name(x)).includes(t) || norm(name(x)).includes(u)) && !da.has(schluessel(x))).sort((a, b) => norm(name(b)).startsWith(t) - norm(name(a)).startsWith(t) || b.zahl - a.zahl);
  const z = passend(index.zutaten, x => x.name, x => 'zutat|' + x.stamm).map(x => ({ art: 'zutat', wert: x.name })), g = passend(index.tags, x => x.name, x => 'tag|' + norm(x.name)).map(x => ({ art: 'tag', wert: x.name }));
  const tags = g.slice(0, Math.max(2, hoechstens - z.length)); return [...z.slice(0, hoechstens - tags.length), ...tags];
}
// Ergebnis: [{ r, da, sonst }]. da = gefundene Zutatenzeilen im Wortlaut, sonst = uebrige; beide null, wenn nicht nach Zutaten gesucht wird.
export function suche(index, marken, text = '') {
  const frei = worteVon(text), fest = marken.filter(m => m.art === 'zutat').map(m => m.wert), tags = marken.filter(m => m.art === 'tag').map(m => norm(m.wert)), namen = marken.filter(m => m.art === 'text').flatMap(m => worteVon(m.wert));
  if (!marken.length && !frei.length) return [];
  const alsZutat = frei.length && frei.every(w => kennt(index, w)) ? frei : [], gesucht = [...new Set([...fest, ...alsZutat])].map(wert => ({ wert, kopf: kopf(wert), worte: zerlegt(wert) })), l = [];
  for (const e of index.eintraege) {
    if (!tags.every(t => e.tags.includes(t)) || !namen.every(w => inFeld(e.titel, w))) continue;
    const echt = (g, z) => z.namen.some(x => gleicheZutat(g.kopf, x.s)) || g.worte.length > 0 && g.worte.every(f => f.staemme.some(x => z.staemme.includes(x))), passt = (g, z) => echt(g, z) || woertlich(z, g.worte), treffer = gesucht.filter(g => e.zeilen.some(z => passt(g, z)));
    if (fest.length && !treffer.some(g => fest.includes(g.wert)) && !fest.some(w => imNamen(e, w))) continue; // "salat," findet auch den Kartoffelsalat
    const imText = frei.every(w => inFeld(e.titel, w) || inFeld(e.tagfeld, w) || inFeld(e.zutatfeld, w));
    if (frei.length && !imText && !treffer.some(g => alsZutat.includes(g.wert))) continue;
    const da = [], sonst = []; for (const z of treffer.length ? e.zeilen : []) if (gesucht.some(g => passt(g, z))) da.push(z.voll); else if (!z.immer) sonst.push(z.kurz);
    l.push({ r: e.r, da: treffer.length ? da : null, sonst: treffer.length ? sonst : null, treffer: treffer.length, echt: treffer.length > 0 && treffer.every(g => e.zeilen.some(z => echt(g, z))), name: frei.length ? frei.every(w => inFeld(e.titel, w)) : false });
  }
  const titel = (a, b) => a.r.titel.localeCompare(b.r.titel, 'de');
  return l.sort(gesucht.length ? (a, b) => b.name - a.name || b.echt - a.echt || (a.sonst?.length ?? 1e9) - (b.sonst?.length ?? 1e9) || b.treffer - a.treffer || titel(a, b) : (a, b) => b.name - a.name || titel(a, b)).map(({ r, da, sonst }) => ({ r, da, sonst }));
}
export const fundZeilen = ({ da, sonst }) => !da ? [] : [`Im Rezept: ${da.join(' · ')}`, ...(sonst.length ? [`Außerdem (${sonst.length}): ${sonst.slice(0, 5).join(', ')}${sonst.length > 5 ? ` und ${sonst.length - 5} weitere` : ''}`] : [])];
