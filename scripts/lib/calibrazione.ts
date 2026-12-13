// Calibrazione e tempi della previsione economica (C5). Partite di prova con semi diversi da
// quelli usati per tararla (taratura: semi 1-20; verifica: da 501 in su). Il giocatore 0 non fa
// spese volontarie (la previsione riguarda la liquidità passiva), gli altri sono computer.
import { boardChoice, cards } from '../../src/data';
import { applyAction, chooseBotAction, createGame, type Action, type GameContext, type GameState } from '../../src/engine';
import { forecast } from '../../src/analysis/forecast';
import '../../src/engine/cityRules'; // regole della campagna (nel gioco: ensureCityRules)

export function passive(s: GameState, ctx: GameContext): Action {
  const actor = s.trade ? s.trade.to : s.phase === 'auction' && s.auction ? s.auction.bidders[s.auction.turn] : s.current;
  if (actor !== 0) return chooseBotAction(s, ctx);
  if (s.trade) return { type: 'rejectTrade' };
  if (s.phase === 'buy') return { type: 'decline' };
  if (s.phase === 'auction') return s.auction?.secret ? { type: 'secretBid', amount: 0 } : { type: 'pass' };
  if (s.phase === 'endTurn' && s.players[0].money >= 0) return { type: 'endTurn' };
  return chooseBotAction(s, ctx);
}

export interface Calibration {
  points: number;
  points3: number;
  inside1: number;
  inside3: number;
  deficitPredicted: number;
  deficitObserved: number;
  ms: number[];
}

export function calibrate(games: number, firstSeed: number, boardId = 'lago', samples = 200, growth?: number): Calibration {
  const ctx: GameContext = { board: boardChoice(boardId).data, cards };
  const out: Calibration = { points: 0, points3: 0, inside1: 0, inside3: 0, deficitPredicted: 0, deficitObserved: 0, ms: [] };
  for (let g = 0; g < games; g++) {
    let s = createGame([{ name: 'P' }, { name: 'B', isBot: true }, { name: 'C', isBot: true }, { name: 'D', isBot: true }], ctx, { seatBonus: 0 }, firstSeed + g);
    const pending: { done1?: boolean; done3?: boolean; round: number; band1: [number, number]; band3: [number, number]; deficit: number; min: number }[] = [];
    let guard = 0;
    const settle = (cashNow: number, round: number, final: boolean) => {
      for (const p of pending) {
        p.min = Math.min(p.min, cashNow);
        if (!p.done1 && (round === p.round + 1 || final)) {
          p.done1 = true;
          out.points++;
          if (cashNow >= p.band1[0] && cashNow <= p.band1[1]) out.inside1++;
        }
        if (!p.done3 && (round === p.round + 3 || final)) {
          p.done3 = true;
          out.points3++;
          if (cashNow >= p.band3[0] && cashNow <= p.band3[1]) out.inside3++;
          out.deficitPredicted += p.deficit;
          if (p.min < 0) out.deficitObserved++;
        }
      }
    };
    while (s.phase !== 'gameOver' && s.round <= 40 && guard++ < 6000) {
      if (s.players[0].money < 0) for (const p of pending) p.min = Math.min(p.min, s.players[0].money);
      if (s.players[0].bankrupt) {
        // fallito: i punti ancora aperti si chiudono con un deficit osservato
        settle(-1, s.round, true);
        break;
      }
      if (s.current === 0 && s.phase === 'roll') {
        settle(s.players[0].money, s.round, false);
        if (s.round % 2 === 0) {
          const t0 = performance.now();
          const f = forecast(s, ctx, 0, { samples, ...(growth !== undefined ? { growth } : {}) });
          out.ms.push(performance.now() - t0);
          pending.push({ round: s.round, band1: [f.bands[0].p10, f.bands[0].p90], band3: [f.bands[1].p10, f.bands[1].p90], deficit: f.bands[1].deficit, min: Infinity });
        }
      }
      s = applyAction(s, passive(s, ctx), ctx);
    }
  }
  return out;
}

