import { getLang, HYPHENATE, spaceName } from './index';

// Sulle caselle del 2D c'è poco posto: il nome intero, senza la nota tra parentesi "(solo in visita)".
// Il nome completo resta nel suggerimento e nella scheda della casella.
export function tileCaption(id: string): string {
  return spaceName(id).replace(/ \([^)]*\)$/, '');
}

// Trattini morbidi (U+00AD) tra le sillabe dei nomi lunghi, in italiano, spagnolo e inglese:
// sulle caselle strette del telefono il nome va a capo come "Can-tiere" o "Sur-pris-es",
// non "Cantier e" o "Surpris es". Il browser mostra il trattino solo dove va davvero a capo.
const VOWEL = /[aeiouàèéìíòóùú]/;
const SHY = '\u00AD';

// Regole semplici per italiano e spagnolo: vocale|consonante+vocale ("Ca-me-lie") e tra due consonanti,
// tranne s+consonante, consonante+l/r/h e "gn" che vanno con la vocale dopo ("Ca-stel-lo", "Cen-tro", "Mon-ta-gna").
function hyphenateRomanceWord(word: string): string {
  const w = word.toLowerCase();
  const isV = (i: number) => VOWEL.test(w[i]);
  let out = word.slice(0, 2);
  for (let i = 2; i < w.length; i++) {
    const pair = (j: number) => w[j] !== w[j + 1] && (w[j] === 's' || 'lrh'.includes(w[j + 1]) || w[j] + w[j + 1] === 'gn');
    const breakHere = i <= w.length - 2 && (
      (isV(i - 1) && !isV(i) && isV(i + 1)) ||
      (isV(i - 1) && !isV(i) && !isV(i + 1) && isV(i + 2) && pair(i)) ||
      (!isV(i - 1) && !isV(i) && isV(i - 2) && (w[i - 1] === w[i] || !pair(i - 1))));
    out += (breakHere ? SHY : '') + word[i];
  }
  return out;
}

// "italian": le vie hanno nomi italiani in ogni lingua. Le parole di 6 lettere (Piazza, Unione) restano intere.
export function softHyphens(text: string, italian = false): string {
  const lang = getLang();
  if (italian || lang === 'it' || lang === 'es') {
    return text.replace(/\p{L}{7,}/gu, hyphenateRomanceWord);
  }
  // le regole dell'inglese arrivano col suo pacchetto di lingua (hyphensEn.ts)
  const own = HYPHENATE[lang];
  return own ? text.replace(/\p{L}{7,}/gu, own) : text;
}
