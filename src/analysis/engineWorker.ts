// Motore in background (ciclo 3, L4): esegue i calcoli pesanti fuori dalla pagina, così le animazioni
// non si fermano mentre il computer pensa. Si avvia da engineClient.ts con new Worker(...).
// Le richieste si eseguono una alla volta, nell'ordine di arrivo; quelle annullate nel frattempo si saltano.
import { ensureCityRules, type GameContext } from '../engine';
import { runTask, type FromEngine, type ToEngine } from './engineTasks';

const scope = self as unknown as { postMessage(msg: FromEngine): void; onmessage: ((e: MessageEvent<ToEngine>) => void) | null };
const contexts = new Map<number, GameContext>();
const cancelled = new Set<number>();
const queue: Extract<ToEngine, { t: 'run' }>[] = [];
let busy = false;

async function pump(): Promise<void> {
  if (busy) return;
  busy = true;
  while (queue.length) {
    // lascia arrivare gli annullamenti prima di ogni calcolo
    await new Promise((ok) => setTimeout(ok, 0));
    const job = queue.shift()!;
    if (cancelled.delete(job.id)) continue;
    try {
      if (job.cityRules) await ensureCityRules();
      const ctx = contexts.get(job.ctx);
      if (!ctx) throw new Error('contesto mancante');
      const result = runTask(job.task, job.args as never, ctx);
      if (!cancelled.delete(job.id)) scope.postMessage({ t: 'done', id: job.id, result });
    } catch (e) {
      scope.postMessage({ t: 'error', id: job.id, message: e instanceof Error ? e.message : String(e) });
    }
  }
  busy = false;
}

scope.onmessage = (e) => {
  const msg = e.data;
  if (msg.t === 'ping') scope.postMessage({ t: 'ready' });
  else if (msg.t === 'ctx') contexts.set(msg.id, { board: msg.ctx.board, cards: msg.ctx.cards });
  else if (msg.t === 'cancel') cancelled.add(msg.id);
  else if (msg.t === 'run') {
    queue.push(msg);
    void pump();
  }
};
scope.postMessage({ t: 'ready' });
