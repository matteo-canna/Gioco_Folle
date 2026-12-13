// Registri di completamento delle 18 tappe (C2): per ogni tappa cerca, con semi e caratteri in
// ordine fisso, una partita in cui il posto 0 (giocato dal computer) completa l'obiettivo
// principale con mosse legali. Scrive tests/fixtures/ciclo2/registri-campagna.json.
// Uso: npm run campagna -- [tentativi per tappa] [--controllo]
import { writeFileSync } from 'node:fs';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, contributionLimit, type Action, type BotProfile, type GameContext, type GameState } from '../src/engine';
import { createStageGame, StageTracker, STAGES } from '../src/progression/campaign';
import type { StageDef } from '../src/contracts/cycle2';
import '../src/engine/cityRules'; // regole della campagna (nel gioco: ensureCityRules)

const TRIES = Number(process.argv[2] ?? 40);
const CHECK = process.argv.includes('--controllo');
const PROFILES: BotProfile[] = [
  { level: 'difficile', style: 'equilibrato' },
  { level: 'difficile', style: 'costruttore' },
  { level: 'difficile', style: 'mercante' },
  { level: 'difficile', style: 'prudente' },
  { level: 'difficile', style: 'collezionista' },
];

// Il giocatore umano simulato: il computer col carattere scelto, più l'attenzione all'obiettivo
// della tappa quando è un progetto (versa il massimo appena può).
export function humanAction(s: GameState, ctx: GameContext, def: StageDef, profile: BotProfile): Action {
  const goals = [def.main, ...def.optional];
  if (s.current === 0 && !s.trade && (s.phase === 'endTurn' || s.phase === 'roll') && s.players[0].money > 0) {
    for (const g of goals) {
      if (g.kind !== 'project' || (s.projects?.[g.projectId]?.stage ?? 0) >= g.stage) continue;
      const limit = contributionLimit(s, ctx, g.projectId, 0);
      const p = s.projects![g.projectId];
      const amount = Math.min(limit, p.target - p.progress, s.players[0].money - 60);
      if (amount > 0 && amount >= Math.min(20, p.target - p.progress)) {
        try {
          applyAction(s, { type: 'contributeProject', projectId: g.projectId, amount }, ctx);
          return { type: 'contributeProject', projectId: g.projectId, amount };
        } catch {
          /* non valida: si prosegue */
        }
      }
    }
  }
  const view = { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, bot: profile } : p)) };
  return chooseBotAction(view, ctx);
}

export function playStage(def: StageDef, seed: number, profile: BotProfile): { actions: Action[]; ok: boolean; medal: string; rounds: number } {
  const data = boardChoice(def.boardId).data;
  const ctx: GameContext = { board: data, cards };
  const initial = createStageGame(def.id, ctx, 'Tu', seed);
  const t = new StageTracker(def, ctx, initial);
  let s = initial;
  const actions: Action[] = [];
  let guard = 0;
  while (s.phase !== 'gameOver' && guard++ < 20000) {
    const a = s.players[ (s.trade ? s.trade.to : s.phase === 'auction' && s.auction ? s.auction.bidders[s.auction.turn] : s.phase === 'mortgageChoice' && s.pendingMortgages?.length ? s.pendingMortgages[0].playerId : s.current) ].isBot ? chooseBotAction(s, ctx) : humanAction(s, ctx, def, profile);
    const next = applyAction(s, a, ctx);
    t.push(s, next, a);
    actions.push(a);
    s = next;
  }
  const o = t.outcome();
  return { actions, ok: o.main, medal: o.medal, rounds: o.rounds };
}

const out: Record<string, { seed: number; profile: BotProfile; medal: string; rounds: number; actions: Action[] }> = {};
const report: string[] = [];
for (const def of STAGES) {
  let wins = 0;
  let tried = 0;
  let first: (typeof out)[string] | null = null;
  for (let k = 0; k < TRIES; k++) {
    const seed = def.setup.seed + k * 1000;
    const profile = PROFILES[k % PROFILES.length];
    const r = playStage(def, seed, profile);
    tried++;
    if (r.ok) {
      wins++;
      first ??= { seed, profile, medal: r.medal, rounds: r.rounds, actions: r.actions };
      if (!CHECK) break;
    }
  }
  if (first) out[def.id] = first;
  report.push(`${def.id}: ${CHECK ? `${wins}/${tried}` : first ? `ok al tentativo ${tried} (${first.medal}, ${first.rounds} giri, ${first.actions.length} mosse)` : 'NESSUN COMPLETAMENTO'}`);
  console.log(report[report.length - 1]);
}
if (!CHECK) writeFileSync('tests/fixtures/ciclo2/registri-campagna.json', JSON.stringify(out) + '\n');
