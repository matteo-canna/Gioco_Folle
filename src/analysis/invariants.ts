// Invarianti della partita (C17): cose che devono valere dopo ogni mossa, qualunque sia la mossa.
// Puro: le usano il laboratorio di simulazione (scripts/laboratorio.ts) e le prove.
import { actingPlayer, HOTEL, interestOn, SECRET_GOAL_BONUS, type Action, type GameContext, type GameState } from '../engine';
import { beatsMoments, beatsMoney, describeStep } from '../engine/beats';
import { bigMoments, moneyChanges } from '../engine/moments';
import { privateView } from '../net/privateView';
import { leaksSecrets, publicSnapshot } from '../net/continuity';
import type { Beat, PrivateSeatView } from '../contracts/cycle3';

export interface InvariantBase {
  // carte di ogni mazzo all'inizio (mazzo + carte esci gratis in mano)
  deckSizes: Record<string, number>;
  // mazzo di ogni carta (gli id delle carte cambiano da mappa a mappa)
  deckOf: Record<string, string>;
  spaces: number;
}

export function invariantBase(state: GameState, ctx: GameContext): InvariantBase {
  const deckOf: Record<string, string> = {};
  for (const [k, d] of Object.entries(state.decks)) if (Array.isArray(d)) for (const c of d) deckOf[c] = k;
  const base = { deckSizes: {}, deckOf, spaces: ctx.board.spaces.length };
  base.deckSizes = deckTotals(state, base);
  return base;
}

function deckTotals(state: GameState, base: Pick<InvariantBase, 'deckOf'>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, d] of Object.entries(state.decks)) if (Array.isArray(d)) out[k] = d.length;
  for (const p of state.players)
    for (const c of p.jailCards) {
      const deck = base.deckOf[c];
      if (deck) out[deck] = (out[deck] ?? 0) + 1;
    }
  return out;
}

// Elenco delle violazioni (vuoto = tutto a posto).
export function checkInvariants(state: GameState, ctx: GameContext, base: InvariantBase): string[] {
  const out: string[] = [];
  const ids = new Set(ctx.board.spaces.map((s) => s.id));
  // soldi: numeri interi finiti
  for (const p of state.players) {
    if (!Number.isFinite(p.money) || !Number.isInteger(p.money)) out.push(`soldi non validi per ${p.id}: ${p.money}`);
    if (p.position < 0 || p.position >= base.spaces) out.push(`posizione fuori dal tabellone per ${p.id}`);
    if (p.bankrupt && p.money > 0) out.push(`fallito con soldi: ${p.id}`);
  }
  // proprietà: una sola per casella, di un giocatore in gioco, case 0-5, ipoteca senza case
  for (const [id, o] of Object.entries(state.ownership)) {
    if (!ids.has(id)) out.push(`casella sconosciuta posseduta: ${id}`);
    const p = state.players[o.owner];
    if (!p) out.push(`proprietario inesistente per ${id}`);
    else if (p.bankrupt) out.push(`casella ${id} di un giocatore fallito`);
    if (!Number.isInteger(o.houses) || o.houses < 0 || o.houses > HOTEL) out.push(`case non valide su ${id}: ${o.houses}`);
    if (o.mortgaged && o.houses > 0) out.push(`ipoteca con case su ${id}`);
  }
  // carte: nessuna sparisce e nessuna si duplica (mazzo + carte in mano)
  const now = deckTotals(state, base);
  for (const [k, n] of Object.entries(base.deckSizes)) if ((now[k] ?? 0) !== n) out.push(`mazzo ${k}: ${now[k] ?? 0} carte invece di ${n}`);
  if (!Number.isFinite(state.pot) || state.pot < 0) out.push(`piatto non valido: ${state.pot}`);
  // turno: chi deve agire è un giocatore in gioco (a partita aperta)
  if (state.phase !== 'gameOver') {
    const who = actingPlayer(state);
    if (!state.players[who] || state.players[who].bankrupt) out.push(`tocca a un giocatore non valido: ${who}`);
    if (state.players.filter((p) => !p.bankrupt).length < 1) out.push('nessun giocatore in gioco');
  }
  // progetti: raccolto mai sopra l'obiettivo e contributi non negativi
  for (const p of Object.values(state.projects ?? {})) {
    if (p.progress < 0 || (p.target > 0 && p.progress > p.target)) out.push(`progetto ${p.id}: ${p.progress}/${p.target}`);
    for (const v of Object.values(p.contributors)) if (v < 0) out.push(`contributo negativo in ${p.id}`);
  }
  return out;
}

// Somma dei soldi di tutti i giocatori più il piatto (per controllare i pagamenti tra giocatori).
export function moneyInPlay(state: GameState): number {
  return state.players.reduce((a, p) => a + p.money, 0) + (state.pot ?? 0);
}

// Pagamenti fatti una volta sola: uno scambio accettato sposta soldi tra giocatori senza crearne né
// distruggerne, a parte gli interessi delle caselle ipotecate che vanno alla banca.
// Per le altre azioni il controllo è affidato alle prove mirate.
export function transferIsConserved(prev: GameState, next: GameState, action: Action, ctx: GameContext): boolean {
  if (action.type !== 'acceptTrade' || !prev.trade) return true;
  const t = prev.trade;
  const interest = interestOn(prev, ctx, [...t.give.spaces, ...t.get.spaces]);
  // un obiettivo segreto completato con lo scambio (uno scambio, stazioni, quartiere...) paga il premio dalla banca
  const goals = (next.secretGoals ?? []).filter((g, i) => g.doneRound !== undefined && prev.secretGoals?.[i]?.doneRound === undefined).length;
  return moneyInPlay(prev) - interest + goals * SECRET_GOAL_BONUS === moneyInPlay(next);
}

// ---------- ciclo 3 (L13): battute, motore in background, vista privata ----------


// Le battute di una mossa tornano con lo stato: soldi per posto e piatto, nessun pagamento senza
// motivo, ogni casella che cambia padrone ha la sua battuta, momenti forti come gli avvisi, id unici.
export function checkBeats(prev: GameState, next: GameState, action: Action, ctx: GameContext, step = 1, beats?: readonly Beat[]): string[] {
  const out: string[] = [];
  const b = beats ?? describeStep(prev, next, action, ctx, { step });
  if (JSON.stringify(beatsMoney(b, next.players.length)) !== JSON.stringify(moneyChanges(prev, next))) out.push('battute: soldi diversi dallo stato');
  const pot = b.reduce((s, x) => s + (x.type === 'payment' && x.amount ? (x.to === 'pot' ? x.amount : 0) - (x.from === 'pot' ? x.amount : 0) : 0), 0);
  if (pot !== (next.pot ?? 0) - (prev.pot ?? 0)) out.push('battute: piatto diverso dallo stato');
  if (b.some((x) => x.type === 'payment' && x.reason === 'other')) out.push('battute: pagamento senza motivo');
  for (const id of Object.keys({ ...prev.ownership, ...next.ownership })) {
    if (prev.ownership[id]?.owner === next.ownership[id]?.owner || next.ownership[id] === undefined) continue;
    if (!b.some((x) => (x.type === 'buy' || x.type === 'auctionEnd' || x.type === 'transfer') && x.spaces.includes(id))) out.push(`battute: ${id} cambia padrone senza battuta`);
  }
  if (JSON.stringify(beatsMoments(b)) !== JSON.stringify(bigMoments(prev, next, ctx))) out.push('battute: momenti forti diversi dagli avvisi');
  if (new Set(b.map((x) => x.id)).size !== b.length) out.push('battute: id ripetuti');
  return out;
}

// La vista privata di un posto dice il vero (soldi, caselle, obiettivo proprio) e lo stato visto
// da quel posto non contiene segreti degli altri.
export function checkPrivateView(state: GameState, ctx: GameContext, seat: number, view: PrivateSeatView = privateView(state, ctx, seat, 0)): string[] {
  const out: string[] = [];
  const p = state.players[seat];
  if (view.seat !== seat) out.push('vista privata: posto sbagliato');
  if (view.money !== p.money) out.push('vista privata: soldi diversi');
  const owned = Object.entries(state.ownership).filter(([, o]) => o.owner === seat).map(([id]) => id).sort();
  if (JSON.stringify(view.properties.map((x) => x.id).sort()) !== JSON.stringify(owned)) out.push('vista privata: caselle diverse');
  const goal = state.secretGoals?.[seat];
  if ((goal?.id ?? null) !== (view.secretGoal?.id ?? null)) out.push('vista privata: obiettivo segreto diverso');
  const bid = state.auction?.sealedBids?.[seat];
  if ((typeof bid === 'number' && bid > 0 ? bid : null) !== view.sealedBid) out.push('vista privata: offerta chiusa diversa');
  const leaks = leaksSecrets(state, publicSnapshot(state, seat), seat);
  if (leaks.length) out.push(`stato del posto ${seat}: segreti visibili (${leaks.join(', ')})`);
  return out;
}

// Il motore in background risponde come quello sulla pagina (stesso JSON).
export function checkWorkerResult(task: string, direct: unknown, worker: unknown): string[] {
  return JSON.stringify(direct) === JSON.stringify(worker) ? [] : [`motore in background: ${task} diverso dal calcolo sulla pagina`];
}
