// Sprachausgabe des Browsers. Nur deutsche Stimmen, sonst bleibt es beim Text.
const syn = () => window.speechSynthesis;
let lauf = 0, halten = [];
async function stimme() {
  if (!syn()) return null;
  const suche = () => { const l = syn().getVoices().filter(v => /^de([-_]|$)/i.test(v.lang)); return l.find(v => v.localService) ?? l[0] ?? null; };
  for (let i = 0; i < 15; i++) { const v = suche(); if (v) return v; if (syn().getVoices().length && i > 4) return null; await new Promise(r => setTimeout(r, 100)); }
  return null;
}
export function still() { lauf++; halten = []; syn()?.cancel(); }
// Ergebnis: 'laeuft', 'keine Stimme', 'kein Ton' oder 'abgebrochen'
export async function sprich(text) {
  still(); const ich = lauf, v = await stimme();
  if (ich !== lauf) return 'abgebrochen'; if (!v) return 'keine Stimme';
  const stuecke = text.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*\s*/g) ?? [text]; // satzweise: lange Texte brechen sonst ab
  return new Promise(fertig => {
    const zeit = setTimeout(() => fertig(ich === lauf ? 'kein Ton' : 'abgebrochen'), 2000);
    halten = stuecke.map((t, i) => { const u = new SpeechSynthesisUtterance(t.trim()); u.voice = v; u.lang = v.lang; u.rate = .95;
      if (!i) { u.onstart = () => { clearTimeout(zeit); fertig('laeuft'); }; u.onerror = () => { clearTimeout(zeit); fertig(ich === lauf ? 'kein Ton' : 'abgebrochen'); }; } return u; });
    for (const u of halten) syn().speak(u);
  });
}
