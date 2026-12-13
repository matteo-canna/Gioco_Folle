// Strato "città" della campagna: progetti (C3) e catene (C4) dopo ogni mossa. Si attiva solo
// con rules.projects o rules.chains; senza, applyAction non lo chiama e la partita è identica.
// Ordine all'inizio di un giro: conseguenze delle catene → dividendi dei progetti → (evento già estratto).
import { dropBankruptChains, expireChains, offerChains, resolveDueChains } from './chains';
import { payProjectDividends, resetProjectTurn } from './projects';
import type { Action } from './rules';
import type { GameContext, GameState } from './state';

export function cityLayerAfter(prev: GameState, next: GameState, action: Action, ctx: GameContext): void {
  if (!next.rules?.projects && !next.rules?.chains) return;
  if (next.phase === 'gameOver') return;
  const turnChanged = next.current !== prev.current || next.round !== prev.round;
  if (next.rules.chains) {
    dropBankruptChains(next);
    offerChains(prev, next, ctx);
    if (turnChanged) expireChains(next, action.type === 'endTurn' || action.type === 'bankrupt' ? prev.current : null);
  }
  if (turnChanged) resetProjectTurn(next);
  if (next.round > prev.round) {
    if (next.rules.chains) resolveDueChains(next, ctx);
    if (next.rules.projects) payProjectDividends(next);
    // chi inizia il giro in debito per una conseguenza deve prima saldarlo
    if (next.players[next.current]?.money < 0 && next.phase === 'roll') next.phase = 'endTurn';
  }
}
