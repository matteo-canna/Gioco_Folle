import { t } from '../i18n';
import { toolIcon } from './mapTools';

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(v, limit));

// La vista sopravvive ai render del turno ma non finisce nel salvataggio.
export class PaperView {
  private scale = 1;
  private x = 0;
  private y = 0;
  private observer?: ResizeObserver;

  reveal: (tile: HTMLElement) => void = () => {};

  reset() {
    this.reveal = () => {};
    this.observer?.disconnect();
    this.scale = 1;
    this.x = this.y = 0;
  }

  mount(board: HTMLElement) {
    this.observer?.disconnect();
    const stage = board.parentElement!;
    const reset = document.createElement('button');
    reset.className = 'paper-reset';
    reset.type = 'button';
    reset.ariaLabel = t('board3d.resetOverview');
    reset.innerHTML = toolIcon('follow');
    stage.append(reset);
    const points = new Map<number, Point>();
    let dragged = false;
    // Le misure arrivano dal ResizeObserver (subito dopo il primo layout): leggerle qui con offsetWidth
    // obbligava il browser a un layout in più a ogni mossa, in mezzo al ridisegno del turno.
    let width = 0, height = 0;
    function center() {
      const r = board.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }
    const draw = () => {
      if (width) {
        this.x = clamp(this.x, width * (this.scale - 1) / 2);
        this.y = clamp(this.y, height * (this.scale - 1) / 2);
      }
      board.style.transform = this.scale === 1 ? '' :
        `translate3d(${this.x}px,${this.y}px,0) scale(${this.scale})`;
      reset.hidden = this.scale === 1;
      // da vicino sul telefono si leggono anche i nomi (phone.css)
      board.toggleAttribute('data-zoom', this.scale > 1.6);
    };
    this.reveal = tile => {
      if (this.scale === 1) return;
      const box = tile.getBoundingClientRect();
      const c = center();
      this.x = c.x - box.x - box.width / 2;
      this.y = c.y - box.y - box.height / 2;
      draw();
    };
    this.observer = new ResizeObserver(([entry]) => {
      const box = entry.borderBoxSize?.[0];
      width = box ? box.inlineSize : board.offsetWidth;
      height = box ? box.blockSize : board.offsetHeight;
      draw();
    });
    this.observer.observe(board);
    draw();

    const zoom = (factor: number, anchor: Point) => {
      const c = center();
      const next = Math.min(3, Math.max(1, this.scale * factor));
      this.x += (anchor.x - c.x) * (1 - next / this.scale);
      this.y += (anchor.y - c.y) * (1 - next / this.scale);
      this.scale = next;
    };
    const home = () => {
      this.scale = 1;
      draw();
      board.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
    };
    reset.onclick = home;
    board.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || !['+', '=', '-', '0'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === '0') return home();
      const r = (e.target as HTMLElement).getBoundingClientRect();
      zoom(e.key === '-' ? .8 : 1.25, { x: r.x + r.width / 2, y: r.y + r.height / 2 });
      draw();
    });
    board.addEventListener('pointerdown', e => {
      if (e.button !== 0 || points.size >= 2) return;
      if (!points.size) dragged = false;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // La cattura sulla casella conserva il clic nativo quando il dito non si muove.
      (e.target as Element).setPointerCapture(e.pointerId);
    });
    board.addEventListener('pointermove', e => {
      const prev = points.get(e.pointerId);
      if (!prev) return;
      const next = { x: e.clientX, y: e.clientY };
      const other = [...points.values()].find(p => p !== prev);
      if (!other && (this.scale === 1 || (!dragged && distance(next, prev) < 5))) return;
      dragged = true;
      if (other) {
        zoom(distance(next, other) / Math.max(1, distance(prev, other)),
          { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 });
      }
      this.x += (next.x - prev.x) / (other ? 2 : 1);
      this.y += (next.y - prev.y) / (other ? 2 : 1);
      points.set(e.pointerId, next);
      draw();
    });
    const release = (e: PointerEvent) => points.delete(e.pointerId);
    board.addEventListener('pointerup', release);
    board.addEventListener('pointercancel', release);
    board.addEventListener('lostpointercapture', release);
    board.addEventListener('click', e => {
      if (dragged && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }
}
