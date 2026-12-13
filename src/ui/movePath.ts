import type { Action, GameContext, GameState } from '../engine';
import { motionReduced } from './motion';

interface StepBeat {
  type: string;
  players: number[];
  path?: number[];
  from?: number | string;
  to?: number | string;
  amount?: number;
}
interface Director {
  describeStep(prev: GameState, next: GameState, action: Action, ctx: GameContext): StepBeat[];
}

// Il motore delle battute arriva dal ramo della logica. Nella build precedente
// e durante il caricamento usiamo il percorso già usato dal diorama.
const module = import.meta.glob<Director>('../engine/beats.ts')['../engine/beats.ts'];
let director: Director | undefined;
let loading = false;
export function prepareDirector() {
  if (!module || loading) return;
  loading = true;
  void module().then(value => { director = value; }).catch(() => { loading = false; });
}

const scripts = new WeakMap<GameState, StepBeat[]>();
export function stageMove(prev: GameState, next: GameState, action: Action, ctx: GameContext) {
  if (!director) return;
  const beats = director.describeStep(prev, next, action, ctx);
  scripts.set(next, beats);
  return beats;
}

export function route(state: GameState, seat: number, from: number, to: number, size: number, jailed: boolean): number[] {
  const script = scripts.get(state)?.filter(b => b.type === 'move' && b.players[0] === seat)
    .flatMap(b => b.path ?? []);
  if (script?.length && script.at(-1) === to) return script;
  if (jailed) return [to];
  const back = (from - to + size) % size;
  const n = back <= 3 ? -back : size - back;
  return Array.from({ length: Math.abs(n) }, (_, i) => (from + Math.sign(n) * (i + 1) + size) % size);
}

// Il movimento parte dalla casella precedente e finisce esattamente sul posto
// assegnato alla pedina, anche se la destinazione è già occupata.
export function paperHops(root: HTMLElement, prev: GameState, next: GameState, pace: number) {
  if (!Number.isFinite(pace) || motionReduced()) return;
  const board = root.querySelector<HTMLElement>('.game2d .stage > .board');
  if (!board) return;
  const moved = next.players.filter(p => p.position !== prev.players[p.id]?.position && !p.bankrupt);
  if (!moved.length) return;
  const cells = board.querySelectorAll<HTMLElement>(':scope > .space');
  const scale = board.getBoundingClientRect().width / board.offsetWidth;
  for (const p of moved) {
    const pawn = board.querySelector<HTMLElement>(`[data-pawn="${p.id}"]`);
    const from = prev.players[p.id]?.position;
    if (!pawn || from === undefined || !scale) continue;
    const steps = route(next, p.id, from, p.position, cells.length, p.inJail);
    if (!steps.length) continue;
    const dest = pawn.getBoundingClientRect();
    const points = [from, ...steps].map((index, i) => {
      if (i === steps.length) return [0, 0];
      const rect = cells[index].getBoundingClientRect();
      return [(rect.x - dest.x + (rect.width - dest.width) / 2) / scale,
        (rect.y - dest.y + (rect.height - dest.height) / 2) / scale];
    });
    const frames: Keyframe[] = [];
    const lift = dest.height / scale * (p.inJail ? 1.8 : .48);
    for (let i = 0; i < steps.length; i++) {
      const [x, y] = points[i];
      const [xx, yy] = points[i + 1];
      for (let j = 0; j < 6; j++) {
        const u = j / 6;
        frames.push({ translate: `${x + (xx - x) * u}px ${y + (yy - y) * u - 4 * u * (1 - u) * lift}px` });
      }
    }
    frames.push({ translate: '0px 0px' });
    const tile = cells[p.position];
    tile.classList.add('landing');
    const animation = pawn.animate(frames, { duration: Math.min(1350, p.inJail ? 550 : steps.length * 170) / pace });
    animation.onfinish = animation.oncancel = () => tile.classList.remove('landing');
    board.addEventListener('pointerdown', () => animation.cancel(), { once: true });
  }
}
