// Previsione economica (C5): intervalli di liquidità a 1 e 3 giri, probabilità di deficit,
// scadenze certe e fattori principali. Si aggiunge agli avvisi di src/ui/advice.ts (dangerAlerts e
// bankerAdvice restano come sono) e riusa reachOdds/rentExposure di botPlan.ts per i controlli.
//
// Cosa prevede: la liquidità "passiva", cioè i contanti se il giocatore non fa nuove spese volontarie
// (acquisti, case, contributi). Movimenti simulati: dadi di tutti (con un generatore indipendente a
// seme esplicito, mai quello della partita), affitti dati e ricevuti agli affitti di adesso,
// stipendio, tasse, Caserma, carte estratte dalla composizione pubblica dei mazzi (mai dall'ordine),
// rate dei prestiti, dividendi dei progetti e conseguenze delle catene. Niente carte da pescare, dadi
// futuri, offerte segrete o obiettivi segreti.
import { computeRent, deckCards, gameCards, salaryOf, seededRng, targetSpace, type GameContext, type GameState, type Rng } from '../engine';
import { projectDividend, splitDividend } from '../engine/projects';
import type { CertainItem, Forecast, ForecastBand, ForecastFactorCode } from '../contracts/cycle2';

export const FORECAST_SAMPLES = 200;
export const FORECAST_HORIZONS = [1, 3];
// Rata del prestito pagata passando dalla Partenza (come nel motore).
const LOAN_INSTALLMENT = 100;

// Probabilità per giro che un avversario con un quartiere completo e i soldi per farlo aggiunga una
// casa prima che ci si fermi (tarata sui semi 1-20, verificata dal 501: vedi scripts/previsione.ts).
export const RENT_GROWTH = 0.35;

export interface ForecastOptions {
  growth?: number;
  seed?: number;
  samples?: number;
  horizons?: number[];
}

// Firma dello stato: cambia a ogni mossa registrata o variazione di soldi e proprietà.
export function forecastKey(state: GameState, player: number): string {
  let h = 2166136261;
  const mix = (n: number) => (h = Math.imul(h ^ (n | 0), 16777619));
  for (const p of state.players) {
    mix(p.money);
    mix(p.position);
    mix(p.bankrupt ? 1 : 0);
  }
  for (const [id, o] of Object.entries(state.ownership).sort(([a], [b]) => a.localeCompare(b))) {
    for (const ch of id) mix(ch.charCodeAt(0));
    mix(o.owner * 16 + o.houses * 2 + (o.mortgaged ? 1 : 0));
  }
  return `${state.seed ?? 0}:${state.eventCount}:${state.round}:${state.current}:${player}:${(h >>> 0).toString(36)}`;
}

export function isForecastStale(f: Forecast, state: GameState): boolean {
  return f.key !== forecastKey(state, f.player);
}

function seedOf(key: string): number {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function percentile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i];
}

interface SimPlayer {
  id: number;
  pos: number;
  jail: boolean;
  jailTurns: number;
  out: boolean;
}

// Effetto in soldi di una carta per "me" (0 se muove soltanto: il movimento non si simula).
function cardMoney(state: GameState, effect: ReturnType<typeof deckCards>[number]['effect'], me: number, others: number): number {
  switch (effect.kind) {
    case 'gain':
      return effect.amount;
    case 'pay':
      return -effect.amount;
    case 'payEachPlayer':
      return -effect.amount * others;
    case 'collectFromEachPlayer':
      return effect.amount * others;
    case 'repairs': {
      let n = 0;
      for (const o of Object.values(state.ownership)) if (o.owner === me) n += o.houses === 5 ? effect.perHotel : o.houses * effect.perHouse;
      return -n;
    }
    case 'choice':
      // si sceglie la meno cara
      return Math.max(...effect.options.map((o) => cardMoney(state, o.effect, me, others)));
    default:
      return 0;
  }
}

export function forecast(state: GameState, ctx: GameContext, player: number, opts: ForecastOptions = {}): Forecast {
  const key = forecastKey(state, player);
  const seed = opts.seed ?? seedOf(key);
  const samples = Math.max(10, Math.floor(opts.samples ?? FORECAST_SAMPLES));
  const horizons = [...new Set((opts.horizons ?? FORECAST_HORIZONS).filter((h) => h >= 1 && h <= 10))].sort((a, b) => a - b);
  const maxH = horizons[horizons.length - 1] ?? 1;
  const rng: Rng = seededRng(seed);
  const size = ctx.board.spaces.length;
  const jailIdx = ctx.board.spaces.findIndex((s) => s.type === 'jail');
  const salary = salaryOf(state, ctx);
  const all = gameCards(ctx);
  const decks = { sorte: deckCards(all, 'sorte', !!state.rules.bigDeck), quartiere: deckCards(all, 'quartiere', !!state.rules.bigDeck) };
  const me = state.players[player];
  const alive = state.players.filter((p) => !p.bankrupt);
  const others = alive.length - 1;
  // affitti attuali per casella (con un 7 per i servizi)
  const growth = Math.max(0, Math.min(1, opts.growth ?? RENT_GROWTH));
  const rentAt = new Map<number, { owner: number; rent: number; next: number; utility: boolean }>();
  ctx.board.spaces.forEach((sp, i) => {
    const o = state.ownership[sp.id];
    if (!o || o.mortgaged) return;
    const rent = computeRent(state, ctx, sp.id, 7);
    let next = rent;
    // quartiere completo di un altro che può ancora costruire: l'affitto può salire di una casa
    if (sp.type === 'property' && o.owner !== player && o.houses < 5) {
      const group = ctx.board.spaces.filter((x) => x.type === 'property' && x.group === sp.group);
      const whole = group.every((x) => state.ownership[x.id]?.owner === o.owner && !state.ownership[x.id]?.mortgaged);
      if (whole && (state.players[o.owner]?.money ?? 0) >= sp.housePrice * group.length) next = Math.round(rent * (sp.rent[o.houses + 1] / Math.max(1, sp.rent[o.houses] * (o.houses === 0 ? 2 : 1))));
    }
    rentAt.set(i, { owner: o.owner, rent, next: Math.max(rent, next), utility: sp.type === 'utility' });
  });
  const certain: CertainItem[] = [];
  for (const s of state.chains?.scheduled ?? []) {
    if (s.player !== player || s.dueRound > state.round + maxH) continue;
    if (!s.ifOwnsGroupStreet) certain.push({ kind: 'chain', round: s.dueRound, amount: s.amount, ref: s.chainId });
  }
  // dividendo dei progetti per giro (stima: le quote possono cambiare se altri versano)
  let dividend = 0;
  for (const p of Object.values(state.projects ?? {})) dividend += splitDividend(state, p, projectDividend(p))[player] ?? 0;

  const results: number[][] = horizons.map(() => []);
  const deficits = horizons.map(() => 0);
  const factorSums: Record<ForecastFactorCode, number> = { rent: 0, income: 0, salary: 0, tax: 0, cards: 0, jail: 0, loan: 0, chain: 0, dividend: 0 };

  for (let k = 0; k < samples; k++) {
    let cash = me.money;
    let loan = me.loan ?? 0;
    let min = cash;
    const sim: SimPlayer[] = alive.map((p) => ({ id: p.id, pos: p.position, jail: p.inJail, jailTurns: p.jailAttempts, out: false }));
    // si parte da chi è di turno: chi ha già giocato in questo giro tocca al giro dopo
    const order = [...sim].sort((a, b) => ((a.id - state.current + state.players.length) % state.players.length) - ((b.id - state.current + state.players.length) % state.players.length));
    let hIdx = 0;
    for (let r = 1; r <= maxH; r++) {
      const round = state.round + r;
      for (const sp of order) {
        const d1 = Math.floor(rng() * 6) + 1;
        const d2 = Math.floor(rng() * 6) + 1;
        const mine = sp.id === player;
        if (sp.jail) {
          if (d1 !== d2 && sp.jailTurns < 2) {
            sp.jailTurns++;
            continue;
          }
          sp.jail = false;
          sp.jailTurns = 0;
          if (d1 !== d2 && mine) {
            cash -= 50;
            if (r === 1) factorSums.jail -= 50;
          }
        }
        const from = sp.pos;
        sp.pos = (sp.pos + d1 + d2) % size;
        if (mine && sp.pos < from) {
          cash += salary;
          if (r === 1) factorSums.salary += salary;
          if (loan > 0 && cash > 0) {
            const inst = Math.min(loan, LOAN_INSTALLMENT, cash);
            cash -= inst;
            loan -= inst;
            if (r === 1) factorSums.loan -= inst;
          }
        }
        const space = ctx.board.spaces[sp.pos];
        const owned = rentAt.get(sp.pos);
        if (owned && owned.owner !== sp.id) {
          const grown = owned.next > owned.rent && rng() < Math.min(1, growth * r) ? owned.next : owned.rent;
          const rent = owned.utility ? Math.round((owned.rent / 7) * (d1 + d2)) : grown;
          if (mine) {
            cash -= rent;
            if (r === 1) factorSums.rent -= rent;
          } else if (owned.owner === player) {
            cash += rent;
            if (r === 1) factorSums.income += rent;
          }
        }
        if (mine && space?.type === 'tax') {
          cash -= space.amount;
          if (r === 1) factorSums.tax -= space.amount;
        }
        if (mine && space?.type === 'card' && space.deck !== 'cantiere') {
          const deck = decks[space.deck];
          if (deck.length) {
            const card = deck[Math.floor(rng() * deck.length)];
            const v = cardMoney(state, card.effect, player, others);
            cash += v;
            if (r === 1) factorSums.cards += v;
            if (card.effect.kind === 'goToJail') {
              sp.pos = jailIdx;
              sp.jail = true;
            }
            if (card.effect.kind === 'moveTo') {
              const target = ctx.board.spaces.findIndex((x) => x.id === targetSpace(ctx.board, (card.effect as { space: string }).space));
              if (target >= 0) {
                if (target < sp.pos) cash += salary;
                sp.pos = target;
              }
            }
          }
        }
        if (space?.type === 'goToJail') {
          sp.pos = jailIdx;
          sp.jail = true;
        }
        if (mine) min = Math.min(min, cash);
      }
      // inizio del giro successivo: catene e dividendi
      for (const s of state.chains?.scheduled ?? []) {
        if (s.player !== player || s.dueRound !== round) continue;
        const holds = !s.ifOwnsGroupStreet || ctx.board.spaces.some((x) => x.type === 'property' && x.group === s.ifOwnsGroupStreet && state.ownership[x.id]?.owner === player);
        if (holds) {
          cash += s.amount;
          if (r === 1) factorSums.chain += s.amount;
        }
      }
      if (dividend) {
        cash += dividend;
        if (r === 1) factorSums.dividend += dividend;
      }
      min = Math.min(min, cash);
      while (hIdx < horizons.length && horizons[hIdx] === r) {
        results[hIdx].push(cash);
        if (min < 0) deficits[hIdx]++;
        hIdx++;
      }
    }
  }
  const bands: ForecastBand[] = horizons.map((h, i) => {
    const sorted = results[i].sort((a, b) => a - b);
    return { rounds: h, p10: percentile(sorted, 0.1), p50: percentile(sorted, 0.5), p90: percentile(sorted, 0.9), deficit: Math.round((deficits[i] / samples) * 1000) / 1000 };
  });
  const factors = (Object.entries(factorSums) as [ForecastFactorCode, number][])
    .map(([code, sum]) => ({ code, amount: Math.round(sum / samples) }))
    .filter((f) => f.amount !== 0)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || a.code.localeCompare(b.code));
  return { player, key, seed, samples, cash: me.money, bands, certain: certain.sort((a, b) => a.round - b.round), factors };
}
