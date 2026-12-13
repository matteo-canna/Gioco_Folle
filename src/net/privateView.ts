// Vista privata di un posto (ciclo 3, L7): quello che il telefono di quel posto mostra e lo schermo
// grande (o chi guarda) no. Puro: niente rete, niente DOM. L'oste la calcola dopo ogni stato e la
// manda SOLO al dispositivo seduto a quel posto (messaggio { t: 'private', view }); agli spettatori
// e agli altri posti non arriva mai.
//
// Cosa è privato e per chi (isPrivateFor):
//  - soldi, caselle, carte "esci di prigione", prestito, scambio aperto: informazioni del tavolo,
//    pubbliche (si vedono anche sullo schermo e negli stati di tutti). Nella vista privata ci sono
//    per comodità: il telefono le mostra senza cercarle nello stato completo.
//  - obiettivo segreto, previsione, scelte di catena in sospeso, consiglio del banchiere, idee di
//    scambio, offerta chiusa nell'asta segreta: solo per quel posto. Lo schermo grande non le mostra
//    per i posti che hanno un telefono (screenHides).
import type { GameContext, GameState } from '../engine';
import { chainChoices } from '../engine';
import type { Message } from '../i18n';
import type { Forecast, TradeAlternative } from '../contracts/cycle2';
import { PRIVATE_FIELDS, type PrivateField, type PrivateSeatView } from '../contracts/cycle3';

export { PRIVATE_FIELDS };
export type { PrivateField, PrivateSeatView };

// Campi che solo il posto stesso può vedere (gli altri sono pubblici al tavolo).
export const SEAT_ONLY: readonly PrivateField[] = ['secretGoal', 'forecast', 'chains', 'advice'];

// Dati calcolati a parte (sono più pesanti: previsione, consiglio, idee di scambio). L'oste li
// chiede con HostRoom.privateExtras; senza, i campi restano vuoti.
export interface PrivateExtras {
  forecast?: Forecast | null;
  advice?: Message | null;
  tradeIdeas?: TradeAlternative[];
}

// La vista privata del posto `seat` allo stato numero `n`.
export function privateView(state: GameState, ctx: GameContext, seat: number, n: number, extra: PrivateExtras = {}): PrivateSeatView {
  const p = state.players[seat];
  const properties = ctx.board.spaces
    .filter((s) => state.ownership[s.id]?.owner === seat)
    .map((s) => ({ id: s.id, houses: state.ownership[s.id].houses, mortgaged: state.ownership[s.id].mortgaged }));
  const goal = state.secretGoals?.[seat];
  const t = state.trade;
  const trade = t && (t.from === seat || t.to === seat) ? { role: t.from === seat ? ('from' as const) : ('to' as const), offer: structuredClone(t) } : null;
  const bid = state.auction?.sealedBids?.[seat];
  let chains: PrivateSeatView['chains'] = [];
  try {
    chains = state.chains ? chainChoices(state, ctx, seat) : [];
  } catch {
    chains = [];
  }
  return {
    seat,
    n,
    name: p?.name ?? '',
    money: p?.money ?? 0,
    properties,
    secretGoal: goal ? { id: goal.id, done: goal.doneRound !== undefined } : null,
    jailCards: [...(p?.jailCards ?? [])],
    loan: p?.loan ?? 0,
    forecast: extra.forecast ?? null,
    chains,
    trade,
    tradeIdeas: trade || state.current !== seat ? [] : (extra.tradeIdeas ?? []),
    advice: extra.advice ?? null,
    sealedBid: typeof bid === 'number' && bid > 0 ? bid : null,
  };
}

// Il campo `field` del posto `seat` è nascosto a `viewer` (null = schermo condiviso o spettatore)?
// phoneSeats: posti che hanno un telefono. Sullo schermo condiviso i segreti dei posti senza
// telefono restano visibili a chi è di turno (come sempre): lì decide l'interfaccia.
export function isPrivateFor(field: PrivateField, seat: number, viewer: number | null, phoneSeats: Iterable<number> = []): boolean {
  if (!SEAT_ONLY.includes(field)) return false;
  if (viewer === seat) return false;
  if (viewer === null) return new Set(phoneSeats).has(seat);
  return true;
}

// Per ogni posto con un telefono, cosa lo schermo grande non deve mostrare.
export function screenHides(state: GameState, phoneSeats: Iterable<number>): Record<number, PrivateField[]> {
  const out: Record<number, PrivateField[]> = {};
  for (const seat of new Set(phoneSeats)) {
    if (!state.players[seat] || state.players[seat].isBot) continue;
    out[seat] = SEAT_ONLY.filter((f) => isPrivateFor(f, seat, null, [seat]));
  }
  return out;
}

// Prove: cosa trapela se `view` arriva a `viewer`. Vuoto se viewer è il posto della vista o se i
// campi riservati sono vuoti.
export function leaksPrivate(view: PrivateSeatView, viewer: number | null): string[] {
  if (viewer === view.seat) return [];
  const out: string[] = [];
  if (view.secretGoal && !view.secretGoal.done) out.push('secretGoal');
  if (view.forecast) out.push('forecast');
  if (view.chains.length) out.push('chains');
  if (view.advice) out.push('advice');
  if (view.tradeIdeas.length) out.push('tradeIdeas');
  if (view.sealedBid !== null) out.push('sealedBid');
  return out;
}

// Controllo di quello che arriva dalla rete (telefono): forma giusta e posto giusto, altrimenti null.
export function cleanPrivateView(raw: unknown, mySeat: number | null): PrivateSeatView | null {
  if (!raw || typeof raw !== 'object' || mySeat === null) return null;
  const v = raw as Partial<PrivateSeatView>;
  if (v.seat !== mySeat || !Number.isInteger(v.n) || typeof v.money !== 'number' || !Array.isArray(v.properties) || !Array.isArray(v.chains)) return null;
  return {
    seat: mySeat,
    n: v.n!,
    name: typeof v.name === 'string' ? v.name.slice(0, 40) : '',
    money: v.money,
    properties: v.properties.filter((p) => p && typeof p.id === 'string').map((p) => ({ id: p.id, houses: Number(p.houses) || 0, mortgaged: !!p.mortgaged })),
    secretGoal: v.secretGoal && typeof v.secretGoal.id === 'string' ? { id: v.secretGoal.id, done: !!v.secretGoal.done } : null,
    jailCards: Array.isArray(v.jailCards) ? v.jailCards.filter((c) => typeof c === 'string') : [],
    loan: typeof v.loan === 'number' ? v.loan : 0,
    forecast: v.forecast && typeof v.forecast === 'object' ? v.forecast : null,
    chains: v.chains,
    trade: v.trade && typeof v.trade === 'object' && (v.trade.role === 'from' || v.trade.role === 'to') ? v.trade : null,
    tradeIdeas: Array.isArray(v.tradeIdeas) ? v.tradeIdeas : [],
    advice: v.advice && typeof v.advice === 'object' && typeof v.advice.k === 'string' ? v.advice : null,
    sealedBid: typeof v.sealedBid === 'number' ? v.sealedBid : null,
  };
}
