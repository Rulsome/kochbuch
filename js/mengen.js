// Zutatenzeilen zerlegen, Zutaten den Schritten zuordnen, Ansage formulieren. Ohne Browser-Abhaengigkeiten.
const BRUCH = { '½': .5, '¼': .25, '¾': .75, '⅓': 1/3, '⅔': 2/3, '⅛': .125 };
const EINHEITEN = [ // [Schreibweisen, Kurzform, gesprochen Einzahl, Mehrzahl, "ein/eine/einen"]
  ['g|gr|gramm', 'g', 'Gramm', 'Gramm', 'ein'], ['kg|kilo|kilogramm', 'kg', 'Kilogramm', 'Kilogramm', 'ein'],
  ['mg', 'mg', 'Milligramm', 'Milligramm', 'ein'], ['ml|milliliter', 'ml', 'Milliliter', 'Milliliter', 'ein'],
  ['cl', 'cl', 'Zentiliter', 'Zentiliter', 'ein'], ['dl', 'dl', 'Deziliter', 'Deziliter', 'ein'], ['l|liter', 'l', 'Liter', 'Liter', 'ein'],
  ['el|esslöffel|eßlöffel', 'EL', 'Esslöffel', 'Esslöffel', 'ein'], ['tl|teelöffel', 'TL', 'Teelöffel', 'Teelöffel', 'ein'],
  ['pck|pkg|päckchen|pk', 'Pck.', 'Päckchen', 'Päckchen', 'ein'], ['packung|packungen|pckg', 'Packung', 'Packung', 'Packungen', 'eine'],
  ['prise|prisen|pr', 'Prise', 'Prise', 'Prisen', 'eine'], ['dose|dosen', 'Dose', 'Dose', 'Dosen', 'eine'], ['glas|gläser', 'Glas', 'Glas', 'Gläser', 'ein'],
  ['bund|bd', 'Bund', 'Bund', 'Bund', 'ein'], ['zehe|zehen', 'Zehe', 'Zehe', 'Zehen', 'eine'], ['zweig|zweige', 'Zweig', 'Zweig', 'Zweige', 'ein'],
  ['stück|stücke|stk|st', 'Stück', 'Stück', 'Stück', 'ein'], ['scheibe|scheiben', 'Scheibe', 'Scheibe', 'Scheiben', 'eine'],
  ['becher', 'Becher', 'Becher', 'Becher', 'ein'], ['tasse|tassen', 'Tasse', 'Tasse', 'Tassen', 'eine'], ['würfel', 'Würfel', 'Würfel', 'Würfel', 'ein'],
  ['blatt|blätter', 'Blatt', 'Blatt', 'Blätter', 'ein'], ['handvoll', 'Handvoll', 'Handvoll', 'Handvoll', 'eine'], ['msp|messerspitze', 'Msp.', 'Messerspitze', 'Messerspitzen', 'eine'],
  ['stange|stangen', 'Stange', 'Stange', 'Stangen', 'eine'], ['kopf|köpfe', 'Kopf', 'Kopf', 'Köpfe', 'ein'], ['schuss', 'Schuss', 'Schuss', 'Schuss', 'ein'], ['tropfen', 'Tropfen', 'Tropfen', 'Tropfen', 'ein'], ['cm', 'cm', 'Zentimeter', 'Zentimeter', 'ein'],
];
const einheitVon = new Map(EINHEITEN.flatMap(e => e[0].split('|').map(s => [s, e])));
const einheitKurz = new Map(EINHEITEN.map(e => [e[1], e]));
const ZAHL = String.raw`(?:\d{1,3}(?:\.\d{3})+(?!\d)|\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔⅛]|\d+\s+\d\/\d|\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔⅛])`;
const zahl = s => {
  s = s.trim(); let m;
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) return +s.replace(/\./g, ""); // 1.000 = tausend
  if ((m = s.match(/^(\d+)\s+(\d)\/(\d)$/))) return +m[1] + m[2] / m[3];
  if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[1] / m[2];
  if ((m = s.match(/^([\d.,]*)\s*([½¼¾⅓⅔⅛])$/))) return (m[1] ? +m[1].replace(',', '.') : 0) + BRUCH[m[2]];
  return +s.replace(',', '.');
};
const reMenge = new RegExp(String.raw`^(?:ca\.?|etwa|circa)?\s*(${ZAHL})(?:\s*(?:-|–|bis)\s*(${ZAHL}))?\s*`, 'i');

// Unglaubwuerdiges melden statt still uebernehmen.
const FLUESSIG = /(wasser|milch|brühe|fond|wein|öl|sahne|saft|essig|bier)$/i, GROB = { g: 5000, ml: 5000, kg: 10, l: 10, EL: 20, TL: 20, "": 30 };
function zweifel(z) {
  if (!/^\p{L}{2}/u.test(z.name) || /\d|[^\p{L}\s.,&()%"-]/u.test(z.name)) return "Zutat unklar";
  if (z.menge !== null && !z.einheit && FLUESSIG.test(z.name)) return "Einheit unklar";
  if (z.menge !== null && (!(z.menge > 0) || z.menge > (GROB[z.einheit] ?? 50) || z.einheit === "g" && z.menge < 1)) return "Menge unklar";
  return "";
}
export function zerlegeZutat(zeile) {
  let r = zeile.trim().replace(/^[-•*·▪◦]\s*/, ''), menge = null, mengeBis = null, einheit = '';
  const m = r.match(reMenge);
  if (m) { menge = zahl(m[1]); mengeBis = m[2] ? zahl(m[2]) : null; r = r.slice(m[0].length); }
  else if (/^(eine?n?|etwas)\s/i.test(r)) { if (/^ein/i.test(r)) menge = 1; r = r.replace(/^\S+\s+/, ''); }
  const w = r.match(/^([A-Za-zÄÖÜäöüß]+)\.?(?=\s|$)/), e = w && einheitVon.get(w[1].toLowerCase());
  if (e && (menge !== null || /^(prise|schuss|handvoll|msp)$/i.test(w[1])) && r.length > w[0].length) { einheit = e[1]; r = r.slice(w[0].length).trim(); if (menge === null) menge = 1; }
  let zusatz = ''; const z = r.match(/\s*(\(.*\)|,.*)$/);
  if (z) { zusatz = z[1].replace(/^[,(]\s*|\)$/g, '').trim(); r = r.slice(0, z.index); }
  const erg = { menge, mengeBis, einheit, name: r.trim(), zusatz, gelesen: zeile.trim() };
  return { ...erg, unsicher: zweifel(erg) };
}
// "Salz und Pfeffer", "Salz, Pfeffer" ohne Menge sind zwei Zutaten.
export function zutatenAusZeile(zeile) {
  const kern = zeile.replace(/^[-•*·▪◦]\s*/, '').trim();
  const je = kern.match(/^je\s+(.*?)\s+([\p{Lu}][\p{L}-]*(?:(?:,\s*|\s+und\s+)[\p{Lu}][\p{L}-]*)+)$/u); // "je 1 TL Salz und Zucker"
  if (je) return je[2].split(/,\s*|\s+und\s+/).map(n => ({ ...zerlegeZutat(`${je[1]} ${n}`), gelesen: zeile }));
  if (!/\d|[½¼¾⅓⅔⅛]/.test(kern) && /^[^()]+$/.test(kern) && kern.split(/,|\sund\s/).every(t => /^[A-ZÄÖÜ][\p{L}-]*$/u.test(t.trim()))) return kern.split(/,|\sund\s/).map(t => zerlegeZutat(t));
  return [zerlegeZutat(zeile)];
}

// --- Zuordnung ---
const klein = s => s.toLowerCase().replace(/ß/g, 'ss');
export const umlautfrei = s => s.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
export const stamm = w => { let s = umlautfrei(klein(w)); if (s === "eier") return "ei"; if (s.length > 3) s = s.replace(s.length > 4 ? /(ern|en|er|es|e|n|(?<![ae]i)s)$/ : /e$/, ""); return s; };
const BEIWERK = /(brustfilet|zeh|schot|filet|pulv|knoll|stang|blatt|blut|flock|kern)$/; // gegen Wortstaemme
const GRUPPEN = { // Sammelwort -> passt auf Zutaten
  nudel: /spaghetti|penne|nudel|tagliatelle|makkaroni|fusilli|pasta/, fleisch: /hack|rind|schwein|huhn|hahnchen|fleisch|lamm/,
  gemus: /zwiebel|knoblauch|karott|mohr|sellerie|lauch|paprika|zucchini|brokkoli|kohl|fenchel/, krauter: /petersili|basilikum|dill|schnittlauch|thymian|rosmarin|oregano|minz/,
  pilz: /champignon|pfifferling|seitling|steinpilz/, kas: /gouda|emmentaler|parmesan|cheddar|gruyere|mozzarella|feta/,
  gewurz: /salz|pfeffer|muskat|paprikapulver|kummel|curry|zimt|chilipulver|oregano/ };
const VERBEN = [[/^(ge)?salz(en|t)$/, /salz$/], [/^(ge)?pfeffer[nt]$/, /pfeffer$/], [/^(ge)?zucker[nt]$/, /zucker$/], [/^(ein|aus|ge|ein ge)?fett(en|e|et)$/, /^fett|butter|margarine/], [/^(ge)?ol(en|t)$/, /ol$/], [/^(ge)?butter[nt]$/, /butter$/]];
export const kopfwort = name => { // letztes grossgeschriebenes Wort vor "zum", "fuer", "in" ...
  const teile = name.replace(/\s*\([^)]*\)/g, '').split(/\s+(?:Type|Typ|Größe|Klasse)\b/)[0].split(/\s+(?:zum|zur|für|aus|nach|in|mit|oder|ohne|vom|von)\s/)[0].split(/\s+/);
  return teile.filter(t => /^[A-ZÄÖÜ]/.test(t)).pop() ?? teile.pop() ?? name; };

function passt(wort, z) { // 0 = nein, 3 = genau, 2 = Zusammensetzung, 1 = Sammelwort
  const w = stamm(wort); const voll = umlautfrei(klein(wort)), zvoll = umlautfrei(klein(z.kopf)); if (w.length < 2) return 0;
  if (w === z.stamm) return 3;
  const kern = z.stamm.replace(BEIWERK, '');
  if (kern.length > 2 && kern !== "back" && w === stamm(kern)) return 3;
  if (/^[A-ZÄÖÜ]/.test(wort)) {
    if (w.length > 1 && z.stamm.endsWith(w) && (w.length > 2 || w === 'ol' || w === 'ei' && /^ei/.test(z.stamm))) return 2; // Brühe -> Gemüsebrühe
    if (voll.length > 3 && zvoll.endsWith(voll)) return 2; // Wein -> Weisswein
    if (z.stamm.length > 3 && w.startsWith(z.stamm)) return 2; // Kartoffelwürfel -> Kartoffeln
    if (kern.length > 3 && kern !== "back" && w.startsWith(kern)) return 2;
    for (const t of z.stamm.split('-')) if (t.length > 3 && w.startsWith(t)) return 2; // Bio-Zitrone
    // Vorderteil: Gurkenscheiben -> Salatgurke
    for (let n = w.length - 3; n >= 4; n--) if (z.stamm.endsWith(w.slice(0, n).replace(/(en|n)$/, ''))  && w.slice(0, n).replace(/(en|n)$/, '').length > 3) return 2;
  } else for (const [v, k] of VERBEN) if (v.test(umlautfrei(klein(wort))) && k.test(z.stamm)) return 2;
  for (const g in GRUPPEN) if (w === g && GRUPPEN[g].test(umlautfrei(klein(z.name)))) return 1;
  return 0;
}
// Woerter, die eine Zutat nur im Namen tragen
const KEIN_TREFFER = /^(salzwasser|wasserbad|butterbrot|butterpapier|olivenfarb|eischnee|tomatenso|rostzwiebel|milchig)/;

export function ordneZu(zutaten, schritte) {
  const zs = zutaten.map((z, i) => ({ ...z, i, kopf: kopfwort(z.name), stamm: stamm(kopfwort(z.name)), beiwort: z.name.split(/\s+/).filter(t => /^[a-zäöü]/.test(t)).map(stamm), benutzt: false, rest: 1 }));
  const erg = schritte.map(() => []);
  const gruppenworte = [...new Set(zs.map(z => z.gruppe).filter(Boolean))];
  schritte.forEach((text, s) => {
    let gruppe = gruppenworte.find(g => new RegExp(String.raw`für (den|die|das) ${g}`, 'i').test(text));
    const worte = [...text.matchAll(/[\p{L}-]+/gu)];
    if (!gruppe && gruppenworte.length) { // Zutaten, die es nur in einer Gruppe gibt, verraten die Gruppe des Schritts
      const zahlen = new Map();
      for (const m of worte) { const t = zs.filter(z => passt(m[0], z) >= 2); if (t.length === 1 && t[0].gruppe) zahlen.set(t[0].gruppe, (zahlen.get(t[0].gruppe) ?? 0) + 1); }
      const l = [...zahlen].sort((a, b) => b[1] - a[1]); if (l.length && l[0][1] > (l[1]?.[1] ?? 0)) gruppe = l[0][0];
    }
    const hier = new Map();
    worte.forEach((m, n) => {
      const wort = m[0]; if (KEIN_TREFFER.test(umlautfrei(klein(wort)))) return;
      let k = zs.map(z => ({ z, p: passt(wort, z) })).filter(x => x.p); if (!k.length) return;
      const best = Math.max(...k.map(x => x.p)); k = k.filter(x => x.p === best);
      // Bei mehreren gleichnamigen: Gruppe, dann Menge im Text, dann Beiwort
      if (k.length > 1 && gruppe) { const t = k.filter(x => x.z.gruppe === gruppe); if (t.length) k = t; }
      const davor = text.slice(0, m.index), mt = davor.match(new RegExp(String.raw`(${ZAHL})\s*(\p{L}+)?\.?\s*(?:\p{Ll}+\s+)?$`, 'u'));
      const menge = mt ? zahl(mt[1]) : null, me = mt?.[2] ? einheitVon.get(mt[2].toLowerCase())?.[1] : '';
      if (k.length > 1 && mt) { const t = k.filter(x => x.z.menge === menge && x.z.einheit === (me ?? '')); if (t.length) k = t; }
      const vor = n ? stamm(worte[n - 1][0]) : '';
      if (k.length > 1) { const t = k.filter(x => x.z.beiwort.includes(vor)); if (t.length) k = t; }
      const vorne = davor.toLowerCase().split(/[.,;]/).pop();
      const halb = /hälfte (der|des|von)\s+(\p{L}+\s+)?$/u.test(vorne), drittel = /(ein|zwei) drittel (der|des|von)\s+$/.exec(vorne);
      const rest = /(restliche|übrige|verbliebene)[nrsm]?\s+(\p{L}+\s+)?$/u.test(vorne) || /rest (der|des|von)\s+$/.test(vorne);
      const etwas = /(etwas|wenig|teil (der|des)|ein paar)\s+$/.test(vorne);
      const mehrdeutig = best > 1 && k.length > 1 && !(best === 3 && new Set(k.map(x => x.z.stamm)).size === 1 && k.every(x => x.z.beiwort.length));
      for (const { z, p } of k) {
        if (hier.has(z.i)) continue;
        let anteil = 1, unsicher = '';
        const teilmenge = menge !== null && z.menge && me === z.einheit && menge < z.menge ? menge / z.menge : 0;
        if (z.benutzt && !(z.rest > 0 && z.rest < 1) && !(z.rest === null)) continue;
        if (teilmenge) anteil = Math.min(teilmenge, z.rest ?? 1);
        else if (halb) anteil = .5; else if (drittel) anteil = (drittel[1] === 'ein' ? 1 : 2) / 3;
        else if (rest || z.benutzt) { if (z.benutzt && !rest) continue; anteil = z.rest; if (anteil === null) unsicher = 'Aufteilung auf mehrere Schritte unklar'; }
        else if (etwas && z.menge) { anteil = null; unsicher = 'Aufteilung auf mehrere Schritte unklar'; }
        if (p === 1 && z.benutzt) continue;
        if (mehrdeutig && !unsicher) unsicher = 'Zutat unklar';
        z.benutzt = true; z.rest = anteil === null ? null : Math.max(0, +(z.rest - anteil).toFixed(9));
        hier.set(z.i, { zutat: z.i, anteil, unsicher, imText: menge !== null && (anteil !== 1 ? !!teilmenge : menge === z.menge && me === z.einheit) });
      }
    });
    if (/(alle|übrige|restliche)n?\s+(übrigen\s+|restlichen\s+)?zutaten/i.test(text)) for (const z of zs) if (!z.benutzt && (!gruppe || z.gruppe === gruppe)) { z.benutzt = true; z.rest = 0; hier.set(z.i, { zutat: z.i, anteil: 1, unsicher: '', imText: false }); }
    erg[s] = [...hier.values()];
  });
  return { schritte: erg, ohneSchritt: zs.filter(z => !z.benutzt).map(z => z.i) };
}

// --- Eingabe und Anzeige ---
const reNurMenge = new RegExp(String.raw`^(?:ca\.?\s*)?(${ZAHL})(?:\s*(?:-|–|bis)\s*(${ZAHL}))?$`, "i");
// Text aus dem Mengenfeld: leer = keine Menge, undefined = keine Zahl
export function liesMenge(t) {
  t = t.trim(); if (!t) return { menge: null, mengeBis: null };
  const m = t.match(reNurMenge); if (!m) return undefined;
  const menge = zahl(m[1]), mengeBis = m[2] ? zahl(m[2]) : null;
  return menge > 0 && Number.isFinite(menge) && (mengeBis === null || mengeBis > menge && Number.isFinite(mengeBis)) ? { menge, mengeBis } : undefined;
}
export const liesEinheit = t => einheitVon.get(t.trim().toLowerCase().replace(/\.$/, ""))?.[1] ?? t.trim();
export function zeigeZahl(n) { // 1.5 -> 1½, sonst Komma
  const g = Math.floor(n), b = Object.entries(BRUCH).find(([, w]) => Math.abs(n - g - w) < .004)?.[0];
  return b ? (g || "") + b : String(+n.toFixed(2)).replace(".", ",");
}
export const zeigeMenge = (z, anteil = 1) => z.menge === null ? "" : zeigeZahl(z.menge * anteil) + (z.mengeBis ? "–" + zeigeZahl(z.mengeBis * anteil) : "");

// --- Ansage ---
const WORT = new Map([[.5, 'halb'], [.25, 'viertel'], [.75, 'dreiviertel']]);
const sprich = n => String(+n.toFixed(2)).replace('.', ',');
export function sprichMenge(z, anteil = 1) {
  const e0 = einheitKurz.get(z.einheit), name = z.einheit && !e0 ? `${z.einheit} ${z.name}` : z.name; // eigene Einheiten mitsprechen
  if (anteil === null) return z.menge === null ? name : `${name}, insgesamt ${sprichMenge({ ...z, name: '' }).trim()}`;
  if (z.menge === null) return name;
  const a = z.menge * anteil, b = z.mengeBis ? z.mengeBis * anteil : null, e = einheitKurz.get(z.einheit);
  const eine = e?.[4] === 'eine';
  if (b) return `${sprich(a)} bis ${sprich(b)}${e ? ' ' + e[3] : ''} ${name}`.trim();
  if (e) {
    if (a === 1) return `${e[4]} ${e[2]} ${name}`.trim();
    if (a === 1.5) return `eineinhalb ${e[3]} ${name}`.trim();
    if (a === .5) return `${eine ? 'eine halbe' : /^(l|g|kg|ml|Bund|Pck\.|Glas|Stück|Blatt)$/.test(e[1]) && e[1] !== 'l' && e[1] !== 'Bund' ? 'ein halbes' : 'ein halber'} ${e[2]} ${name}`.trim();
    if (WORT.has(a)) return `${eine ? 'eine' : 'ein'} ${WORT.get(a)} ${e[2]} ${name}`.trim();
    return `${sprich(a)} ${e[3]} ${name}`.trim();
  }
  if (a === 1) return `einmal ${name}`.trim(); if (a === .5) return `ein halbes Stück ${name}`.trim(); if (a === 1.5) return `eineinhalb ${name}`.trim();
  return `${sprich(a)} ${name}`.trim();
}
export const reihe = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l.at(-1);
export const sprichText = t => t
  .replace(/(\d)\s*(?:-|–)\s*(?=\d)/g, '$1 bis ').replace(/(\d)\s*½/g, '$1 einhalb').replace(/½/g, 'ein halb').replace(/¼/g, 'ein viertel').replace(/¾/g, 'drei viertel')
  .replace(/(\d)\s*°\s*C?\b/g, '$1 Grad').replace(/\bMin\.|\bMin\b/g, 'Minuten').replace(/\bStd\.|\bStd\b/g, 'Stunden')
  .replace(/(\d|halb|viertel)\s*(kg|mg|g|ml|cl|dl|l|EL|TL|Pck\.|Msp\.|cm)(?![\p{L}])/gu, (_, v, e) => { const x = einheitKurz.get(e); return `${v} ${/\b1$/.test(v) ? x[2] : x[3]}`; });
export function ansage(zutaten, zuordnung, text, nr) {
  const n = zuordnung.filter(x => !x.imText).map(x => sprichMenge(zutaten[x.zutat], x.anteil));
  return `Schritt ${nr}. ${n.length ? `Du brauchst: ${reihe(n)}. ` : ''}${sprichText(text)}`;
}
