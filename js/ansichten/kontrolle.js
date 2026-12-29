// Kontrolle nach dem Import und Bearbeiten: gleiche Felder. Jede Eingabe wird sofort als Entwurf gesichert.
import { h, taste, symbol, symbolTaste, gehe, kopf, hinweis, menue, blatt, bildElement, zahlwort, sicher, melde, beimVerlassen, zurueck, heim, zeige, pfad } from '../kern.js';
import { alle, hole, setze, speichereRezept, loescheEntwurf, raeumeAuf, vorgang, tauscheEntwuerfe } from '../speicher.js';
import { ordneNeu, schluessel, leereZutat, leererSchritt, leeresRezept, setzeMenge, vergissTeil, alsTeil, setzeName, nameMitZusatz, bereinige } from '../entwurf.js';
import { liesMenge, liesEinheit, zeigeMenge, zeigeZahl } from '../mengen.js';
import { zeigeZutat, fuerSchritt } from '../kochtext.js';
import { vorschlag } from '../erkennen.js';
import { ordneText, lege } from '../einlesen.js';
import { zuPruefen, verwirfEntwurf, bieteRueck, weitergearbeitet } from './import.js';
import { teile as teileEntwurf } from '../teilen.js';
import { hebeAn } from '../format.js';
import { verborgen, sperreKochen } from './sammlung.js';
const gleich = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
let gefragt = null; // Entwurf, fuer den "Weiter bearbeiten" schon beantwortet ist

export async function kontrolle(id, reihe = '0', stelle = '') {
  const e = await hole('entwuerfe', id); if (!e || verborgen.has(id)) return [kopf('Rezept prüfen'), h('div.leer', h('p', 'Dieser Entwurf ist nicht mehr da.'))];
  if (e.zuordnen) return zuordnen(id, reihe);
  const sammlung = (await alle('rezepte')).filter(x => !verborgen.has(x.id)), r = e.rezept = hebeAn(e.rezept), neuGeschrieben = !e.rezeptId && !e.quelle;
  e.teilmengen ??= {}; ordneNeu(r, e.bestaetigt); // nach einem Abbruch mitten in der Eingabe stimmt die Zuordnung sonst nicht
  const uebrig = await zuPruefen(), gesamt = +reihe, doppelt = e.rezeptId ? null : () => sammlung.find(x => r.titel && gleich(x.titel, r.titel)) ?? (e.einzeln && r.original[0]?.pruefsumme ? sammlung.find(x => x.original.some(o => o.pruefsumme === r.original[0].pruefsumme) && x.original[0].seiten.length === r.original[0].seiten.length) : null);
  const seit = performance.now(); let leisteHier = null, ersetze = false, fertig = false, uhr = 0, schreibt = Promise.resolve();
  const teile = []; // abgeleitete Stellen; Eingabefelder bleiben beim Auffrischen unberuehrt
  const teil = (fn, kl = 'div.teil') => { const d = h(kl); const neu = () => d.replaceChildren(...[fn()].flat(3).filter(Boolean)); teile.push(neu); neu(); return d; };
  const frisch = () => { clearTimeout(uhr); uhr = 0; teile.forEach(t => t()); };
  const sichere = () => { weitergearbeitet(); e.geaendert = true; const k = structuredClone(e); schreibt = schreibt.then(() => fertig ? null : setze('entwuerfe', k)).catch(melde); };
  // Nach dem Verlassen eines Felds verzoegert auffrischen, sonst rutscht die gerade angetippte Taste weg.
  const neu = (sofort) => { ordneNeu(r, e.bestaetigt); sichere(); clearTimeout(uhr); if (sofort) frisch(); else uhr = setTimeout(frisch, 250); };
  const weg = fn => { r.offen = r.offen.filter(o => !fn(o)); };
  const passt = o => { e.bestaetigt.push(schluessel(o)); r.offen = r.offen.filter(x => x !== o && schluessel(x) !== schluessel(o)); neu(true); };
  const stelleBox = (o, ...mehr) => h('div.stelle', h('p', symbol('warn', 20), h('span', `Bitte prüfen: ${o.grund}`)), ...mehr, taste('Stimmt so', () => passt(o), { 'data-t': 'stimmt' }));
  const offenBei = (ort, k) => r.offen.filter(o => o.ort === ort && o.id === k), offenRezept = re => r.offen.filter(o => o.ort === 'rezept' && re.test(o.grund));
  // Rueckgaengig holt nur das Geloeschte zurueck; spaetere Eingaben bleiben.
  const entferne = (feld, x, text) => {
    const i = r[feld].indexOf(x), stellen = r.offen.filter(o => o.id === x.id), bezug = r.schritte.filter(s => s.vonHand && s !== x).flatMap(s => s.zutaten.filter(y => y.zutatId === x.id).map(y => [s.id, y]));
    r[feld].splice(i, 1); neu(true); male();
    leisteHier = hinweis(text, { zurueck: async () => { if (fertig || pfad().split('/')[2] !== id || !flaeche.isConnected) return; r[feld].splice(Math.min(i, r[feld].length), 0, x); r.offen.push(...stellen); for (const [sid, y] of bezug) r.schritte.find(s => s.id === sid)?.zutaten.push(y); neu(true); male(); } });
  };

  const teileAb = sicher(async s => {
    if (fertig) return; document.activeElement?.blur?.(); clearTimeout(uhr); await schreibt; const vorher = structuredClone(e), zwei = teileEntwurf(e, s.id); if (!zwei || fertig) return;
    fertig = true; try { await tauscheEntwuerfe([], zwei, e); } catch (x) { fertig = false; throw x; }
    const alterWeg = pfad(), folgt = gesamt > 1 || uebrig.length < 2; await gehe(`/entwurf/${id}/${gesamt > 1 ? gesamt + 1 : folgt ? 2 : 0}`, true);
    bieteRueck(folgt ? 'Geteilt. Das neue Rezept kommt nach diesem.' : 'Geteilt. Das neue Rezept steht bei den ungeprüften.', [zwei[1].id], [vorher], alterWeg);
  });
  // --- Zutaten ---
  const zutatZeile = z => {
    const fehler = h('p.fehler', { hidden: true }, 'Bitte eine Zahl eingeben, zum Beispiel 1,5.');
    let roh = false; // getippt, aber noch nicht abgeschlossen; "change" fehlt, wenn am Ende wieder der alte Wert dasteht
    const nimmMenge = () => { const m = liesMenge(menge.value); weg(o => o.ort === "zutat" && o.id === z.id && o.grund === "Menge unklar"); setzeMenge(r, z, m ?? { menge: null, mengeBis: null }, e.teilmengen); if (!m) r.offen.push({ ort: "zutat", id: z.id, grund: "Menge unklar" }); return !!m; };
    const mengeFertig = () => { if (!roh) return; roh = false; weg(o => o.ort === "zutat" && o.id === z.id); fehler.hidden = nimmMenge(); neu(); };
    const menge = h('input', { value: zeigeMenge(z), 'aria-label': 'Menge', inputmode: 'text', autocomplete: 'off', oninput: () => { roh = true; nimmMenge(); sichere(); }, onchange: mengeFertig, onblur: mengeFertig });
    const einheit = h('input', { value: z.einheit, 'aria-label': 'Einheit', autocomplete: 'off', autocapitalize: 'off', oninput: () => { z.einheit = einheit.value.trim(); sichere(); }, onchange: () => { z.einheit = einheit.value = liesEinheit(einheit.value); weg(o => o.ort === 'zutat' && o.id === z.id && o.grund !== 'Menge unklar'); neu(); } });
    const name = h('textarea', { value: nameMitZusatz(z), rows: 1, 'aria-label': 'Zutat', autocomplete: 'off', oninput: () => { setzeName(z, name.value); sichere(); }, onchange: () => { setzeName(z, name.value); name.value = nameMitZusatz(z); weg(o => o.ort === 'zutat' && o.id === z.id && o.grund === 'Zutat unklar'); neu(); } });
    const pruef = teil(() => { const l = offenBei('zutat', z.id); return l.map((o, i) => stelleBox(o, i === 0 && z.gelesen ? h('p.gelesen', `Gelesen: ${z.gelesen}`) : null)); });
    const wo = teil(() => { const l = r.schritte.flatMap((s, i) => s.zutaten.some(x => x.zutatId === z.id) ? [i + 1] : []); return l.length ? h('small', `Schritt ${l.join(', ')}`) : null; });
    return h('div.zutatfeld', { 'data-id': z.id }, h('div.felder', menge, einheit, name, symbolTaste('mal', 'Zutat löschen', () => entferne('zutaten', z, 'Zutat gelöscht'), { 'data-t': 'zutatWeg' })), fehler, wo, pruef);
  };
  // --- Schritte ---
  const schrittFeld = (s, i) => {
    const text = h('textarea', { value: s.text, rows: 2, 'aria-label': `Schritt ${i + 1}`, 'data-t': 'schritt' + i, oninput: () => { s.text = text.value; sichere(); }, onchange: () => { s.text = text.value; e.bestaetigt = e.bestaetigt.filter(k => !k.startsWith(`schritt|${s.id}|`)); if (s.text.trim()) weg(o => o.grund === 'Zubereitung nicht gefunden'); neu(); } });
    const verschiebe = d => () => { const l = r.schritte, k = l.indexOf(s); if (k + d < 0 || k + d >= l.length) return; l.splice(k, 1); l.splice(k + d, 0, s); neu(true); male(); };
    const mengen = teil(() => [s.zutaten.length ? h('small', 'Mengen in diesem Schritt') : null, h('div.marken', s.zutaten.map(x => h('span.marke', zeigeZutat(fuerSchritt(r.zutaten.find(z => z.id === x.zutatId), s, x), x.anteil))), taste('Mengen ändern', () => mengenBlatt(s), { 'data-t': 'mengen' + i }))]);
    const luecke = teil(() => offenBei('vorSchritt', s.id).map(o => stelleBox(o, taste('Schritt hier einfügen', () => { weg(x => x === o); r.schritte.splice(r.schritte.indexOf(s), 0, leererSchritt()); neu(true); male(); }))));
    return [luecke, h('div.schrittfeld', { 'data-id': s.id }, h('div.schrittkopf', h('b', `Schritt ${i + 1}`), symbolTaste('punkte', 'Menü', () => menue(`Schritt ${i + 1}`, [...(i ? [['Nach oben', verschiebe(-1)]] : []), ...(i < r.schritte.length - 1 ? [['Nach unten', verschiebe(1)]] : []), ...(i && !e.rezeptId ? [['Ab hier neues Rezept', () => teileAb(s)]] : []), ['Löschen', () => entferne('schritte', s, 'Schritt gelöscht')]]), { 'data-t': 'schrittmenue' + i })), text, mengen, teil(() => offenBei('schritt', s.id).map(o => stelleBox(o))))];
  };
  const mengenBlatt = async s => {
    const wahl = new Map(s.zutaten.map(x => [x.zutatId, x.anteil])), genau = new Set(s.zutaten.filter(x => x.genau).map(x => x.zutatId)), nr = r.schritte.indexOf(s) + 1, namen = r.zutaten.filter(z => z.name);
    const ok = await blatt(`Mengen in Schritt ${nr}`, zu => {
      const zeilen = namen.map(z => {
        const d = h('div.wahl'), mal = () => {
          const an = wahl.has(z.id), a = wahl.get(z.id), feld = h('input', { value: a !== 1 && a !== undefined && a !== null && z.menge ? zeigeZahl(z.menge * a) : '', 'aria-label': `Teilmenge ${z.name}`, placeholder: 'Menge', oninput: () => { const m = liesMenge(feld.value); wahl.set(z.id, m?.menge ? alsTeil(m.menge / z.menge) : null); genau.add(z.id); warnung(); } });
          const summe = h('p.neben', { hidden: true }), warnung = () => { const x = wahl.get(z.id), andere = r.schritte.filter(t => t !== s && t.vonHand).flatMap(t => t.zutaten).filter(t => t.zutatId === z.id).reduce((m, t) => m + (t.anteil ?? 0), 0), alles = andere + (x ?? 0); summe.hidden = !(x && z.menge && alles > 1.001); if (!summe.hidden) summe.textContent = `In allen Schritten zusammen ${zeigeZahl(z.menge * alles)} ${z.einheit}, in der Zutatenliste ${zeigeZahl(z.menge)} ${z.einheit}.`; };
          d.replaceChildren(h('label.zeile', h('input', { type: 'checkbox', checked: an, 'data-t': 'wahl', onchange: ev => { if (ev.target.checked) wahl.set(z.id, 1); else wahl.delete(z.id); mal(); } }), h('span', zeigeZutat(z))));
          if (an) { d.append(h('div.umfang', h('button', { type: 'button', 'aria-pressed': String(a === 1), onclick: () => { wahl.set(z.id, 1); mal(); } }, 'Ganze Menge'), h('button', { type: 'button', 'aria-pressed': String(a !== 1), disabled: !z.menge, 'data-t': 'teilmenge', onclick: () => { if (a === 1) wahl.set(z.id, null); mal(); d.querySelector('.felder input')?.focus(); } }, 'Teilmenge')));
            if (!z.menge) d.append(h('p.neben', 'Trage zuerst die Menge in der Zutatenliste ein.')); else if (a !== 1) d.append(h('div.felder', feld, h('span', z.einheit))); d.append(summe); warnung(); }
        }; mal(); return d; });
      return [...(zeilen.length ? zeilen : [h('p', 'Trage zuerst Zutaten ein.')]), taste('Übernehmen', () => zu(true), { 'data-t': 'uebernehmen' }, 'voll')];
    });
    if (!ok) return; const alt = new Map(s.zutaten.map(x => [x.zutatId, x]));
    for (const id of new Set([...alt.keys(), ...wahl.keys()])) if (wahl.get(id) !== alt.get(id)?.anteil) vergissTeil(e.teilmengen, s, id);
    s.zutaten = [...wahl].map(([zutatId, anteil]) => ({ zutatId, anteil, ...(anteil !== 1 && genau.has(zutatId) ? { genau: true } : {}), imText: alt.get(zutatId)?.anteil === anteil && alt.get(zutatId).imText })); s.vonHand = true; weg(o => o.ort === 'schritt' && o.id === s.id); neu(true);
  };
  // --- Bild ---
  const bildAendern = () => menue('Bild ändern', [['Bild wählen', () => bildFeld.click()], ...(e.erstesBild || r.original.length && r.bildId ? [['Seite aus dem Original', () => { if (e.erstesBild) r.bildId = e.erstesBild; neu(true); }]] : []), ['Kein Bild', () => { if (!e.erstesBild && r.original.length) e.erstesBild = r.bildId; r.bildId = null; neu(true); }]]);
  const bildFeld = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: sicher(async ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; let b; try { b = await createImageBitmap(f); } catch { return hinweis('Dieses Bild lässt sich nicht öffnen.'); }
    const m = Math.min(1, 1200 / Math.max(b.width, b.height)), c = new OffscreenCanvas(Math.max(1, Math.round(b.width * m)), Math.max(1, Math.round(b.height * m))); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const d = await lege(Object.assign(await c.convertToBlob({ type: 'image/jpeg', quality: .85 }), { name: 'Bild' })); await schreibt;
    if (r.original.length && !e.erstesBild && r.bildId) e.erstesBild = r.bildId; r.bildId = d.id; e.geaendert = true; weitergearbeitet(); await vorgang(['dateien', 'entwuerfe'], 'readwrite', async s => { await s.dateien.setze(d); await s.entwuerfe.setze(structuredClone(e)); }); frisch(); }) });
  // --- Kopf und Rahmen ---
  const titelFehler = h('p.fehler', { hidden: true }, 'Bitte gib einen Titel ein.');
  const titel = h('input', { value: r.titel, id: 'titel', 'data-t': 'titel', autocomplete: 'off', oninput: () => { r.titel = titel.value; if (r.titel.trim()) titelFehler.hidden = true; sichere(); }, onchange: () => { if (r.titel.trim()) weg(o => o.grund === 'Titel nicht gefunden'); neu(); } });
  const portionen = h('input', { value: r.portionen ?? '', id: 'portionen', inputmode: 'numeric', autocomplete: 'off', oninput: () => { const n = parseInt(portionen.value, 10); r.portionen = n > 0 && n < 1000 ? n : null; sichere(); }, onchange: () => { const n = parseInt(portionen.value, 10); r.portionen = n > 0 && n < 1000 ? n : null; portionen.value = r.portionen ?? ''; neu(); } });
  const nimmTag = t => { t = t.replace(/\s+/g, ' ').trim(); const da = [...new Set(sammlung.flatMap(x => x.tags))].find(x => gleich(x, t)) ?? t; if (da && !r.tags.some(x => gleich(x, da))) r.tags.push(da); };
  const tag = h('input', { id: 'tags', value: e.tagRest ?? '', 'data-t': 'tags', autocomplete: 'off', placeholder: 'Neuer Tag, mit Komma trennen', oninput: () => { if (!tag.value.includes(',')) { e.tagRest = tag.value; return sichere(); } const l = tag.value.split(','); tag.value = e.tagRest = l.pop().trimStart(); l.forEach(nimmTag); neu(true); }, onkeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); nimmTag(tag.value); tag.value = e.tagRest = ''; neu(true); } }, onchange: () => { nimmTag(tag.value); tag.value = e.tagRest = ''; neu(); } });
  const tagListe = () => { const viel = [...new Set(sammlung.flatMap(x => x.tags))].filter(t => !r.tags.includes(t)).slice(0, 6); return [h('div.marken', r.tags.map(t => h('button.marke', { type: 'button', 'aria-label': `Tag ${t} entfernen`, onclick: () => { r.tags = r.tags.filter(x => x !== t); neu(true); } }, t, symbol('mal', 16)))), viel.length ? h('div.marken', viel.map(t => h('button.marke.matt', { type: 'button', onclick: () => { nimmTag(t); neu(true); } }, symbol('plus', 16), t))) : null]; };
  const zurStelle = () => { const s = flaeche.querySelector('.stelle'); s?.scrollIntoView({ block: 'center' }); s?.querySelector('button').focus({ preventScroll: true }); };
  const flaeche = h('div.formular');
  const textTaste = () => taste('Gelesenen Text neu zuordnen', () => gehe(`/zuordnen/${id}/${reihe}`), { 'data-t': 'neuZuordnen' });
  const male = () => {
    teile.length = 0; clearTimeout(uhr); const rolle = scrollY;
    flaeche.replaceChildren(...[
      doppelt ? teil(() => { const d = doppelt(); if (!d) { ersetze = false; return null; } return h('div.kasten', h('p', h('b', `${d.titel} gibt es schon.`)), taste('Vorhandenes ansehen', () => gehe('/rezept/' + d.id)), h('div.umfang', h('button', { type: 'button', 'aria-pressed': String(!ersetze), onclick: () => { ersetze = false; frisch(); } }, 'Als neues speichern'), h('button', { type: 'button', 'data-t': 'ersetzen', 'aria-pressed': String(ersetze), onclick: () => { ersetze = true; frisch(); } }, 'Vorhandenes ersetzen'))); }) : null,
      teil(() => r.offen.length ? h('div.warnkasten', symbol('warn'), h('span', `${zahlwort(r.offen.length, 'Stelle', 'Stellen')} bitte prüfen`), taste('Zur ersten Stelle', zurStelle, { 'data-t': 'ersteStelle' })) : e.quelle ? h('p.neben', 'Alles erkannt. Kurz drüberschauen genügt.') : null),
      e.text && offenRezept(/^(Zutaten|Zubereitung)/).length ? textTaste() : null,
      h('label', { for: 'titel' }, 'Titel'), titel, titelFehler, teil(() => offenRezept(/^Titel/).map(o => stelleBox(o))),
      h('div.bildzeile', teil(() => bildElement(r.bildId, 'klein')), bildFeld, taste('Bild ändern', bildAendern)),
      h('label', { for: 'portionen' }, 'Portionen'), portionen, h('label', { for: 'tags' }, 'Tags'), tag, teil(tagListe),
      h('h2', 'Zutaten'), teil(() => offenRezept(/^Zutaten/).map(o => stelleBox(o))), r.zutaten.flatMap((z, i) => [z.gruppe && z.gruppe !== r.zutaten[i - 1]?.gruppe ? h('h3', z.gruppe) : null, zutatZeile(z)]),
      taste('Zutat hinzufügen', () => { r.zutaten.push({ ...leereZutat(), gruppe: r.zutaten.at(-1)?.gruppe ?? '' }); weg(o => o.grund === 'Zutaten nicht gefunden'); neu(true); male(); [...flaeche.querySelectorAll('.zutatfeld')].at(-1).querySelector('input').focus(); }, { 'data-t': 'zutatNeu' }),
      h('h2', 'Schritte'), teil(() => offenRezept(/^Zubereitung/).map(o => stelleBox(o))), r.schritte.map(schrittFeld),
      taste('Schritt hinzufügen', () => { r.schritte.push(leererSchritt()); neu(true); male(); [...flaeche.querySelectorAll('.schrittfeld textarea')].at(-1).focus(); }, { 'data-t': 'schrittNeu' }),
      teil(() => offenRezept(/^Nicht übernommen/).map(o => stelleBox(o, taste('Als Schritt anfügen', () => { weg(x => x === o); r.schritte.push({ ...leererSchritt(), text: o.grund.replace(/^Nicht übernommen: /, '') }); neu(true); male(); })))),
      e.text && !offenRezept(/^(Zutaten|Zubereitung)/).length ? textTaste() : null,
    ].flat(3).filter(Boolean)); scrollTo(0, rolle);
  };
  const speichere = sicher(async () => {
    if (fertig || gesamt > 1 && performance.now() - seit < 1000) return; document.activeElement?.blur?.(); if (tag.value.trim()) { nimmTag(tag.value); tag.value = ''; }
    if (!r.titel.trim()) { titelFehler.hidden = false; titel.scrollIntoView({ block: 'center' }); titel.focus({ preventScroll: true }); return; }
    clearTimeout(uhr); fertig = true; leisteHier?.ende(); weitergearbeitet(); const d = ersetze ? doppelt?.() : null, k = bereinige(structuredClone(r), e.bestaetigt); let alt;
    try {
      await schreibt; if (d) Object.assign(k, { id: d.id, favorit: d.favorit, erstellt: d.erstellt, tags: [...new Set([...d.tags, ...k.tags])] });
      else if (e.rezeptId) k.favorit = (await hole('rezepte', e.rezeptId))?.favorit ?? k.favorit;
      alt = await speichereRezept(k, id);
    } catch (x) { fertig = false; throw x; }
    const aufraeumen = () => raeumeAuf([e.dateiId, e.erstesBild, ...(e.reste ?? []), r.bildId, alt?.bildId, ...(alt?.original ?? []).map(o => o.dateiId)]);
    const ruecknahme = d ? { zurueck: async () => { e.geaendert = true; await vorgang(['rezepte', 'entwuerfe'], 'readwrite', async s => { await s.rezepte.setze(alt); await s.entwuerfe.setze(e); }); await zeige(); }, danach: aufraeumen } : {};
    if (!d) aufraeumen().catch(x => console.warn(x));
    if (e.rezeptId) { sperreKochen(); await zurueck(); return hinweis('Gespeichert'); }
    const rest = gesamt > 1 ? uebrig.filter(x => x.id !== id) : [];
    if (rest.length) { hinweis('Gespeichert', ruecknahme); return gehe(`/entwurf/${rest[0].id}/${gesamt}`, true); }
    hinweis(gesamt > 1 ? `${gesamt} Rezepte geprüft` : 'Rezept gespeichert', ruecknahme); if (gesamt > 1) await heim(); else { sperreKochen(); await gehe("/rezept/" + k.id, true); }
  });
  beimVerlassen(async ziel => {
    leisteHier?.ende(); // ihr Rueckgaengig gilt nur auf diesem Bildschirm
    clearTimeout(uhr); if (fertig) return; document.activeElement?.blur?.(); await schreibt; if (/^\/(original|zuordnen|rezept\/)/.test(ziel) && ziel !== '/rezept/' + e.rezeptId) return;
    gefragt = null;
    if (!e.geaendert && (e.rezeptId || neuGeschrieben)) { fertig = true; return loescheEntwurf(id); }
    if (!verborgen.has(id)) hinweis(e.rezeptId ? 'Als Entwurf behalten. Du findest es unter „Bearbeiten“.' : 'Als Entwurf behalten. Du findest es unter Rezepte.');
  });
  male(); if (stelle === 'offen') setTimeout(zurStelle, 50);
  if (e.rezeptId && e.geaendert && gefragt !== id) { gefragt = id; setTimeout(async () => { const w = await blatt('Es gibt einen ungespeicherten Entwurf.', zu => [taste('Weiter bearbeiten', () => zu('w'), {}, 'voll'), taste('Verwerfen', () => zu('v'), { 'data-t': 'verwerfen' })]); if (w === 'v') verwerfe(); }, 50); } else gefragt = id;
  const verwerfe = () => { verwirfEntwurf(e); fertig = true; zurueck(); };
  const nr = gesamt > 1 ? `${Math.max(1, gesamt - uebrig.length + 1)} von ${gesamt}` : '';
  return [kopf(e.rezeptId ? 'Rezept bearbeiten' : neuGeschrieben ? 'Neues Rezept' : 'Rezept prüfen', nr ? h('small', nr) : '', r.original.length ? taste('Original', () => gehe('/original/entwuerfe/' + id), { 'data-t': 'original' }) : '', symbolTaste('punkte', 'Menü', () => menue('Entwurf', [['Entwurf verwerfen', verwerfe]]), { 'data-t': 'menue' })),
    flaeche, h('footer.unten', (() => { const t = taste('Speichern', speichere, { 'data-t': 'speichern' }, 'voll'), neuText = () => { t.textContent = r.offen.length ? `Speichern, ${zahlwort(r.offen.length, 'Stelle', 'Stellen')} offen` : 'Speichern'; }; neuText(); new MutationObserver(neuText).observe(flaeche, { childList: true, subtree: true }); return t; })())];
}

// Ausweg ohne Ueberschriften: antippen, wo Zutaten und Zubereitung beginnen.
export async function zuordnen(id, reihe = '0') {
  const e = await hole('entwuerfe', id); if (!e?.text) return [kopf('Text zuordnen'), h('div.leer', h('p', 'Kein gelesener Text vorhanden.'))];
  let { zutatenAb: za, schritteAb: sa } = vorschlag(e.text); const liste = h('div.textzeilen');
  const art = i => { const z = za !== null && i >= za && !(sa !== null && sa > za && i >= sa), s = sa !== null && i >= sa && !(za !== null && za > sa && i >= za); return z ? 'zutat' : s ? 'schritt' : 'kopf'; };
  const male = () => { liste.replaceChildren(...e.text.flatMap((t, i) => [i === za ? h('h2', 'Zutaten') : null, i === sa ? h('h2', 'Zubereitung') : null, h('button.' + art(i), { type: 'button', 'data-t': 'zeile' + i, onclick: () => menue(t.slice(0, 60), [['Hier beginnen die Zutaten', () => { za = i; if (sa === i) sa = null; male(); }], ['Hier beginnt die Zubereitung', () => { sa = i; if (za === i) za = null; male(); }]]) }, t)]).filter(Boolean)); knopf.disabled = za === null && sa === null; };
  const knopf = taste('Zuordnung übernehmen', sicher(async () => { knopf.disabled = true; weitergearbeitet(); await setze('entwuerfe', ordneText(e, za, sa)); if (pfad().startsWith('/zuordnen')) zurueck(); else await zeige(); }), { 'data-t': 'zuordnen' }, 'voll'); male();
  const ohne = taste('Selbst abtippen', sicher(async () => { const l = leeresRezept(), r = e.rezept; weitergearbeitet(); await setze('entwuerfe', { ...e, zuordnen: false, geaendert: true, rezept: { ...r, zutaten: r.zutaten.length ? r.zutaten : l.zutaten, schritte: r.schritte.length ? r.schritte : l.schritte } }); if (pfad().startsWith('/zuordnen')) zurueck(); else await zeige(); }));
  return [kopf('Text zuordnen', e.rezept.original.length ? taste('Original', () => gehe('/original/entwuerfe/' + id)) : ''), h('div.formular', h('p', e.zuordnen ? 'Der Text wurde gelesen, aber Zutaten und Zubereitung waren nicht zu unterscheiden.' : 'Achtung: Deine Änderungen an Titel, Zutaten und Schritten werden durch den gelesenen Text ersetzt.'), h('p', 'Tippe die Zeile an, bei der die Zutaten beginnen, und die Zeile, bei der die Zubereitung beginnt.'), liste), h('footer.unten', ohne, knopf)];
}
