// Divisione in sillabe delle parole inglesi sulle caselle: fa parte del pacchetto inglese (packs.ts),
// così chi gioca in italiano o spagnolo non la scarica.
const SHY = '\u00AD';

// Parole inglesi (e nomi propri sulle caselle non-via in inglese) con divisione sillabica esatta.
const EN_HYPHENS: Record<string, string> = {
  surprises: 'sur·pris·es',
  surprise: 'sur·prise',
  station: 'sta·tion',
  disabled: 'dis·abled',
  parking: 'park·ing',
  lingotto: 'lin·got·to',
  mazzini: 'maz·zi·ni',
  vallette: 'val·let·te',
  lakeside: 'lake·side',
  visiting: 'vis·it·ing',
  electric: 'elec·tric',
  company: 'com·pa·ny',
  waterworks: 'wa·ter·works',
  neighbourhood: 'neigh·bour·hood',
  neighborhood: 'neigh·bor·hood',
  community: 'com·mu·ni·ty',
  property: 'prop·er·ty',
  boulevard: 'bou·le·vard',
  gardens: 'gar·dens',
  central: 'cen·tral',
  mountain: 'moun·tain',
  harbour: 'har·bour',
  lighthouse: 'light·house',
  terrace: 'ter·race',
  terraces: 'ter·races',
  windmill: 'wind·mill',
  windmills: 'wind·mills',
  waterfall: 'wa·ter·fall',
  waterfalls: 'wa·ter·falls',
  ferries: 'fer·ries',
  landing: 'land·ing',
  railway: 'rail·way',
  express: 'ex·press',
  capital: 'cap·i·tal',
  district: 'dis·trict',
  auction: 'auc·tion',
  fortune: 'for·tune',
};

const EN_PREFIXES = ['inter', 'trans', 'super', 'under', 'over', 'dis', 'pre', 'out', 'sub', 'non', 'un', 're'];
const EN_SUFFIXES = ['tion', 'sion', 'ment', 'ness', 'less', 'ship', 'able', 'ible', 'ing', 'ful', 'ous', 'ity', 'ist', 'ism', 'ery', 'ory', 'ary', 'age', 'dom'];
const EN_CLUSTERS = new Set(['ch', 'sh', 'th', 'ph', 'wh', 'ck', 'qu', 'ng', 'gh', 'tr', 'dr', 'br', 'cr', 'fr', 'gr', 'pr', 'pl', 'cl', 'bl', 'fl', 'gl', 'sl', 'st', 'sp', 'sc', 'sk']);

// Applica gli stessi punti di divisione preservando maiuscole e minuscole della parola originale.
function applyPattern(word: string, pattern: string): string {
  let out = '';
  let idx = 0;
  for (const ch of pattern) {
    if (ch === '·') out += SHY;
    else {
      out += word[idx] ?? ch;
      idx++;
    }
  }
  return out;
}

export function hyphenateEnglishWord(word: string): string {
  const w = word.toLowerCase();
  const known = Object.hasOwn(EN_HYPHENS, w) ? EN_HYPHENS[w] : undefined;
  if (known) return applyPattern(word, known);

  // Euristica prudente per parole inglesi lunghe non in elenco: prefissi, suffissi e doppie consonanti,
  // sempre con almeno 2 lettere prima e dopo ogni trattino morbido.
  const breaks = new Set<number>();
  const canBreak = (pos: number) => pos >= 2 && pos <= w.length - 2;

  for (const pre of EN_PREFIXES) {
    if (w.startsWith(pre) && canBreak(pre.length) && w.length - pre.length >= 3) {
      breaks.add(pre.length);
      break;
    }
  }
  for (const suf of EN_SUFFIXES) {
    if (w.endsWith(suf) && canBreak(w.length - suf.length) && w.length - suf.length >= 3) {
      breaks.add(w.length - suf.length);
      break;
    }
  }
  const isV = (i: number) => /[aeiouy]/.test(w[i]);
  for (let i = 2; i <= w.length - 2; i++) {
    if (!isV(i - 1) && !isV(i) && isV(i - 2) && isV(i + 1)) {
      const pair = w[i - 1] + w[i];
      if (w[i - 1] === w[i] || !EN_CLUSTERS.has(pair)) breaks.add(i);
    }
  }

  // Assicura che ogni segmento fra due trattini abbia almeno 2 lettere.
  const sorted = [...breaks].sort((a, b) => a - b);
  let out = '';
  let last = 0;
  for (const b of sorted) {
    if (b - last < 2 || w.length - b < 2) continue;
    out += word.slice(last, b) + SHY;
    last = b;
  }
  return out + word.slice(last);
}
