// Esportazione del registro della partita in testo semplice, nella lingua scelta.
import type { GameState } from '../engine';
import { format, type Lang, type MsgKey } from '../i18n';

// Trasforma una singola voce del registro nella lingua richiesta.
function formatEntry(line: GameState['log'][number], lang: Lang): string {
  if (line && typeof line === 'object') {
    return format(lang, line.k as MsgKey, line.p && typeof line.p === 'object' ? line.p : undefined);
  }
  return String(line ?? '');
}

// Restituisce il registro della partita come righe "Giro N · Giocatore · testo tradotto"
// (o "Round N · Player · translated text" in inglese). Funzione pura, senza DOM.
export function logToText(state: GameState, lang: Lang): string {
  if (!state.log.length) return '';

  // Conta i cambi di giro presenti nel registro per allinearsi a state.round anche su stati parziali.
  let totalWraps = 0;
  let scanIdx = -1;
  let scanSeen = false;
  for (const line of state.log) {
    if (line && typeof line === 'object' && line.k === 'log.turn' && line.p?.name !== undefined) {
      const idx = state.players.findIndex((p) => p.name === String(line.p!.name));
      if (idx >= 0) {
        if (scanSeen && idx <= scanIdx) totalWraps++;
        scanIdx = idx;
        scanSeen = true;
      }
    }
  }

  let round = Math.max(1, state.round - totalWraps);
  let lastIdx = -1;
  let seenTurn = false;
  let activePlayer = state.players[0]?.name ?? '';
  const out: string[] = [];

  for (const line of state.log) {
    let who = activePlayer;
    if (line && typeof line === 'object') {
      if (line.k === 'log.turn' && line.p?.name !== undefined) {
        const name = String(line.p.name);
        const idx = state.players.findIndex((p) => p.name === name);
        if (idx >= 0) {
          if (seenTurn && idx <= lastIdx) round++;
          lastIdx = idx;
          seenTurn = true;
        }
        activePlayer = name;
        who = name;
      } else if (line.p?.name !== undefined) {
        who = String(line.p.name);
      }
    }
    const text = formatEntry(line, lang);
    const roundLabel = format(lang, 'log.roundLabel', { n: round });
    out.push(who ? `${roundLabel} · ${who} · ${text}` : `${roundLabel} · ${text}`);
  }

  return out.join('\n');
}

// Righe di "Cosa è successo" più corte: le azioni uguali di seguito dello stesso giocatore
// (costruire, vendere case, ipotecare) diventano una riga sola, per esempio
// "Bruno costruisce 7 case: Malga (3), Fienile (2), Mulino (2)."
// "spaceName" scrive il nome della casella nella lingua di chi legge.
const GROUPED: Record<string, MsgKey> = {
  'log.builds': 'log.buildsMany',
  'log.sellsHouse': 'log.sellsHouseMany',
  'log.mortgages': 'log.mortgagesMany',
};

export function compactNews(lines: readonly GameState['log'][number][], spaceName: (id: string) => string): GameState['log'][number][] {
  const out: GameState['log'][number][] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = line && typeof line === 'object' ? line.k : '';
    const many = GROUPED[key];
    if (!many || typeof line !== 'object') {
      out.push(line);
      i++;
      continue;
    }
    const name = line.p?.name;
    let j = i;
    const counts = new Map<string, number>();
    while (j < lines.length) {
      const l = lines[j];
      if (!l || typeof l !== 'object' || l.k !== key || l.p?.name !== name) break;
      const sp = String(l.p?.space ?? '');
      counts.set(sp, (counts.get(sp) ?? 0) + 1);
      j++;
    }
    const n = j - i;
    if (n === 1) out.push(line);
    else {
      const list = [...counts].map(([id, c]) => (c > 1 ? `${spaceName(id)} (${c})` : spaceName(id))).join(', ');
      out.push({ k: many, p: { name: String(name ?? ''), n, list } });
    }
    i = j;
  }
  return out;
}
