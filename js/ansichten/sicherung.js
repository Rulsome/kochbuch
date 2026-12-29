import { h, taste, kopf, hinweis, zahlwort, sicher, melde, beimVerlassen, zeige, heim, schliesseHinweis } from '../kern.js';
import { alle, wert, loescheRezepte, istZuNeu } from '../speicher.js';
import { erstelle, lies, vergleiche, uebernimm, merkeSicherung, dateiname, Unlesbar, Abbruch } from '../sicherung.js';
import { verborgen } from './sammlung.js';
import { zuPruefen } from './import.js';
export const letzteText = async () => { const t = await wert('letzteSicherung'); return t ? `Letzte Sicherung: ${new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}` : 'Noch nie gesichert'; };
const FALSCH = 'Diese Datei ist keine lesbare Kochbuch-Sicherung. Es wurde nichts verändert.', NEUER = 'Die Sicherung stammt aus einer neueren App-Fassung. Öffne die App einmal mit Internet und versuche es erneut.';
const rezepteZahl = n => zahlwort(n, 'Rezept', 'Rezepte');
export async function sicherung() {
  await schliesseHinweis(); // ein eben geloeschtes Rezept ist jetzt wirklich weg und kann aus der Sicherung zurueckkommen
  const anzahl = (await alle('rezepte')).filter(r => !verborgen.has(r.id)).length, offen = (await zuPruefen()).length;
  const stand = h('p', { 'data-t': 'letzte' }, await letzteText()), flaeche = h('div.stapel', { role: 'status', 'data-t': 'sicherstand' }); let steuer = null;
  beimVerlassen(() => steuer?.abort());
  const wahl = h('input', { type: 'file', hidden: true, 'aria-label': 'Sicherung wählen', onchange: sicher(async e => { const d = e.target.files[0]; e.target.value = ''; if (d) await pruefe(d); }) }); // ohne "accept": Android kennt die Endung nicht
  const los = taste('Jetzt sichern', () => sichere(), { 'data-t': 'sichern', disabled: !anzahl }, 'voll'), ein = taste('Sicherung einlesen', () => wahl.click(), { 'data-t': 'einlesen' });
  // Eine Arbeit zur Zeit, mit Fortschritt und "Abbrechen"
  const arbeite = async (text, fn) => {
    if (steuer) return; const ich = steuer = new AbortController(), balken = h('progress', { max: 1, value: 0, 'aria-label': 'Fortschritt' }); los.disabled = ein.disabled = true;
    flaeche.replaceChildren(h('p', text), balken, taste('Abbrechen', () => ich.abort(), { 'data-t': 'abbrechen' }));
    try { return await fn({ signal: ich.signal, fortschritt: (n, von) => { balken.max = von || 1; balken.value = n; } }); }
    catch (e) { flaeche.replaceChildren(); if (e instanceof Abbruch) flaeche.append(h('p', 'Abgebrochen. Es wurde nichts verändert.')); else if (e instanceof Unlesbar) flaeche.append(h('p.fehler', FALSCH)); else if (istZuNeu(e)) flaeche.append(h('p.fehler', NEUER)); else melde(e); }
    finally { steuer = null; ein.disabled = false; los.disabled = !anzahl; }
  };
  const sichere = () => arbeite('Sicherung wird erstellt', async o => {
    const s = await erstelle({ ...o, ohne: verborgen }); if (o.signal.aborted) throw new Abbruch();
    const url = URL.createObjectURL(s.blob); h('a', { href: url, download: dateiname() }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    await merkeSicherung(); stand.textContent = await letzteText(); flaeche.replaceChildren(h('p', { 'data-t': 'gesichert' }, 'Sicherung erstellt. Sie liegt meist im Ordner Downloads.'));
  });
  const pruefe = d => arbeite('Sicherung wird geprüft', async o => {
    const s = await lies(d, o), v = await vergleiche(s), dazu = [...v.neu, ...v.anders];
    const zahlen = [v.neu.length && zahlwort(v.neu.length, 'neues Rezept', 'neue Rezepte'), v.vorhanden && `${v.vorhanden} schon vorhanden`, v.anders.length && `${v.anders.length} mit Unterschieden`].filter(Boolean).join(', ');
    flaeche.replaceChildren(h('h2', 'Sicherung einlesen?'), h('p', { 'data-t': 'vorschau' }, zahlen ? zahlen + '.' : 'Die Sicherung enthält keine Rezepte.'),
      ...(dazu.length ? [h('p.neben', 'Vorhandene Rezepte bleiben unverändert.' + (v.anders.length ? ' Rezepte mit Unterschieden kommen als zweites Rezept „… (aus Sicherung)“ dazu.' : '')), taste('Einlesen', () => uebernehme(s, dazu), { 'data-t': 'uebernehmen' }, 'voll'), taste('Abbrechen', () => flaeche.replaceChildren(), { 'data-t': 'nicht' })] : [h('p.neben', 'Es gibt nichts einzulesen.')]));
    flaeche.scrollIntoView({ block: 'nearest' });
  });
  const uebernehme = (s, dazu) => arbeite('Rezepte werden eingelesen', async o => {
    const neu = await uebernimm(s, dazu, o); await heim();
    hinweis(`${rezepteZahl(neu.length)} eingelesen`, { zurueck: async () => { await loescheRezepte(neu); await zeige(); } });
  });
  return [kopf('Sicherung'), h('div.stapel', stand, h('p', 'Deine Rezepte liegen nur auf diesem Handy. Mit einer Sicherung gehen sie nicht verloren.'), los,
    anzahl ? '' : h('p.neben', 'Es gibt noch nichts zu sichern.'), offen ? h('p.neben', `${rezepteZahl(offen)} noch ungeprüft. Gesichert werden nur gespeicherte Rezepte.`) : '', ein, wahl), flaeche];
}
