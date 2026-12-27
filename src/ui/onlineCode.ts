// Codici dei tavoli online: piccoli e puri, così restano nel pacchetto iniziale mentre la sala
// d'attesa (online.ts) si carica solo quando si apre un tavolo.

// lettere e numeri che non si confondono a voce o scritti a mano (niente 0/O, 1/I/L)
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

export function tableCode(random: () => number = Math.random): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[Math.floor(random() * CODE_CHARS.length)]).join('');
}

// Codice scritto da una persona: maiuscole, senza spazi o trattini. null se non è valido.
export function cleanCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[\s-]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_CHARS.includes(c)) ? code : null;
}

export function codeFromHash(hash: string): string | null {
  try {
    return cleanCode(decodeURIComponent(/tavolo=([^&]+)/.exec(hash)?.[1] ?? ''));
  } catch {
    return null; // link rovinato
  }
}

// Link da mandare agli amici: stessa pagina con il codice dopo il #.
export function tableLink(code: string, loc: Pick<Location, 'origin' | 'pathname' | 'search'> = location): string {
  return `${loc.origin}${loc.pathname}${loc.search}#tavolo=${code}`;
}
