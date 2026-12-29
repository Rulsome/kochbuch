// Aus Textzeilen werden Rezepte. Ohne Browser-Abhaengigkeiten.
import { zutatenAusZeile, ordneZu } from './mengen.js';
const Z = /^(die )?zutaten(liste)?\s*(?:$|[:(–-]|(?:für|je|pro)\b|\d)(?!.*(?<!person|portion)en\.$)/i, S = /^(zubereitung|anleitung|so geht'?s|so wird'?s gemacht|arbeitsschritte|schritte)\b[\s:]*$/i;
const PORT = /(\d+)\s*(?:-\s*\d+\s*)?(portionen|portion|personen|person|stück|pers\.?)/i, PORT2 = /portionen\s*:?\s*(\d+)/i;
// Portionsangabe unter "Zutaten". "2 Portionen Reis" und "Für den Teig 1 Stück Butter" sind Zutaten: Steht noch etwas anderes da, darf die Zeile nicht still verschwinden.
const ANZAHL = String.raw`(?:(?:ca\.?|circa|etwa|ungefähr|je)\s*)?\d+(?:\s*(?:-|–|bis)\s*\d+)?\s*`, PORTZEILE = new RegExp(String.raw`^(?:(?:(?:für\s+)?${ANZAHL}(?:portion(?:en)?|person(?:en)?|pers)|für\s+${ANZAHL}stück|portionen\s*:?\s*\d+)(?![\p{L}\d])[\s.:)]*(\([^()]*\)\s*[.:]?|(?:à|a)\s*\d+\s*\p{L}+)?|${ANZAHL}stück[\s.:)]*)$`, 'iu');
// Was hinter "Zutaten" noch steht: eine Zutat ("Zutaten: 500 g Mehl") oder nur eine Angabe ("für 1 Blech", "(26er Springform)")
const MASSANGABE = /\d\s*(g|kg|ml|cl|l|EL|TL)\b/;
const kopfRest = z => {
  const f = z.replace(/^(die )?zutaten(liste)?\s*[:–-]*\s*/i, ''), angabe = /^\(/.test(f) || /^(für|je|pro)\b[^:]*:?$/i.test(f); if (angabe) return MASSANGABE.test(f) && !PORTZEILE.test(f) ? f : '';
  const r = f.replace(/^(für|je|pro)\b[^:]*:\s*/i, '').trim(); return /\p{L}/u.test(r) && !PORTZEILE.test(r) ? r : '';
};
const NACHSATZ = /^(tipps?|hinweis|info|nährwerte?|variante|guten appetit|pro (portion|stück)|kalorien)\b/i;
const ABKUERZUNG = /(^|\s)(ca|min|mind|std|bzw|evtl|ggf|inkl|max|nr|pck|msp|z\. ?b|d\. ?h)\.$/i;
const GRUPPE = /^(?:für (?:den|die|das) |)([\p{L}-]+)\s*:$/iu;

export const istZubereitung = z => S.test(z);
export function erkenneRezepte(text) {
  const zeilen = text.split(/\r?\n/).map(z => z.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const anf = zeilen.flatMap((z, i) => Z.test(z) ? [i] : []);
  if (!anf.length) return [];
  // Titel jedes Rezepts: Zeilen zwischen Ende des vorigen und "Zutaten"
  const starts = anf.map((a, n) => { if (!n) return 0; let i = a - 1; while (i > anf[n - 1] && (PORT.test(zeilen[i]) || PORT2.test(zeilen[i]))) i--; return i; });
  return starts.map((s, n) => { const bis = starts[n + 1] ?? zeilen.length; return { ...einRezept(zeilen.slice(s, bis)), von: s, bis }; });
}
function einRezept(zeilen) {
  const unsicher = [], zi = zeilen.findIndex(z => Z.test(z)), si = zeilen.findIndex((z, i) => i > zi && S.test(z));
  const kopf = zeilen.slice(0, zi), titel = kopf.find(z => !PORT.test(z) && !PORT2.test(z)) ?? '';
  if (!titel) unsicher.push('Titel nicht gefunden');
  let portionen = null; for (const [i, z] of zeilen.slice(0, zi + 2).entries()) { if (i > zi && !PORTZEILE.test(z) && !PORT2.test(z)) continue; const m = z.match(PORT2) ?? z.match(PORT); if (m) { portionen = +m[1]; break; } }
  if (si < 0) unsicher.push('Zubereitung nicht gefunden');
  const zutaten = []; let gruppe = '';
  const zz = [], neben = kopfRest(zeilen[zi]); if (neben) { if (/\d/.test(neben) && !/^(\(|(für|je|pro)\b)/i.test(neben)) zz.push(neben); else unsicher.push(`Nicht übernommen: ${zeilen[zi]}`); } // "Zutaten: 500 g Mehl"
  for (const z of zeilen.slice(zi + 1, si < 0 ? undefined : si)) { if (zz.length && !GRUPPE.test(zz.at(-1)) && !GRUPPE.test(z) && /^[a-zäöü(]/.test(z) && !/^(je|etwas|ein|ca|für|n\. ?b)\b|^[a-zäöü][^(]*\d/.test(z)) zz[zz.length - 1] += " " + z; else zz.push(z); }
  for (const z of zz) {
    const pz = z.match(PORTZEILE); if (pz) { if (pz[1]) unsicher.push(`Nicht übernommen: ${z}`); continue; }
    const g = z.match(GRUPPE); if (g) { gruppe = g[1]; continue; }
    for (const t of zutatenAusZeile(z)) zutaten.push({ ...t, gruppe });
  }
  let letzte = 0, weg = null; const roh = si < 0 ? [] : zeilen.slice(si + 1), nummeriert = roh.filter(z => /^\d+[.)]\s/.test(z)).length > 1, schritte = [];
  for (const z of roh) {
    const m = z.match(/^(\d+)[.)]\s+(.*)/);
    // Tipp und Naehrwerte sind keine Schritte. Danach geht es mit der naechsten Nummer oder nach einem Satzende weiter.
    if (weg && !(nummeriert ? m && +m[1] > letzte && +m[1] <= letzte + 2 : /[.!]$/.test(weg.at(-1)) && /^[A-ZÄÖÜ\d]/.test(z) && !NACHSATZ.test(z))) { weg.push(z); continue; }
    if (weg) { unsicher.push(`Nicht übernommen: ${weg.join(" ")}`); weg = null; }
    if (schritte.length && NACHSATZ.test(z)) { weg = [z]; continue; }
    if (nummeriert ? m && +m[1] > letzte && +m[1] <= letzte + 2 : !schritte.length || /[.!:]$/.test(schritte.at(-1)) && !ABKUERZUNG.test(schritte.at(-1)) && /^[A-ZÄÖÜ\d]/.test(z)) { if (nummeriert) { if (+m[1] !== letzte + 1) unsicher.push({ grund: `Schritt ${letzte + 1} fehlt`, vor: schritte.length }); letzte = +m[1]; } schritte.push(m ? m[2] : z); }
    else if (schritte.length) { const v = schritte.at(-1); schritte[schritte.length - 1] = /\p{Ll}-$/u.test(v) && /^\p{Ll}/u.test(z) ? v.slice(0, -1) + z : v + ' ' + z; }
  }
  if (weg) unsicher.push(`Nicht übernommen: ${weg.join(" ")}`);
  const zu = ordneZu(zutaten, schritte);
  return { titel, portionen, zutaten, schritte: schritte.map((text, i) => ({ text, zutaten: zu.schritte[i] })), ohneSchritt: zu.ohneSchritt, unsicher };
}
// Ausweg ohne Ueberschriften: Der Nutzer zeigt, wo Zutaten und Zubereitung beginnen (Zeilennummer oder null).
export function ausText(zeilen, zutatenAb, schritteAb) {
  const n = zeilen.length, za = zutatenAb ?? n, sa = schritteAb ?? n, ohne = l => l.filter(z => !Z.test(z) && !S.test(z));
  const zutaten = zutatenAb === null ? [] : zeilen.slice(za, sa > za ? sa : n), schritte = schritteAb === null ? [] : zeilen.slice(sa, za > sa ? za : n);
  const e = einRezept([...ohne(zeilen.slice(0, Math.min(za, sa))), 'Zutaten', ...ohne(zutaten), ...(schritteAb === null ? [] : ['Zubereitung', ...ohne(schritte)])]);
  if (!e.zutaten.length) e.unsicher.push('Zutaten nicht gefunden');
  return e;
}
export function vorschlag(zeilen) { // laengste Folge von Zeilen, die mit einer Menge beginnen (eine Luecke erlaubt)
  const m = zeilen.map(z => z.length < 60 && !/^\d+[.)]\s/.test(z) && !PORT.test(z) && zutatenAusZeile(z)[0].menge !== null); let best = null;
  for (let i = 0; i < m.length; i++) if (m[i]) { let j = i, zahl = 1; for (let k = i + 1; k < m.length && k <= j + 2; k++) if (m[k]) { j = k; zahl++; } if (!best || zahl > best.zahl) best = { zahl, von: i, bis: j + 1 }; i = j; }
  if (!best || best.zahl < 2) return { zutatenAb: null, schritteAb: null };
  while (best.bis < zeilen.length && zeilen[best.bis].length < 30 && !/[.!]$|^\d+[.)]/.test(zeilen[best.bis])) best.bis++; // Salz, Pfeffer
  return { zutatenAb: best.von, schritteAb: best.bis < zeilen.length ? best.bis : null };
}
