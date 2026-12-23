// Il canale tra i dispositivi. Nel gioco sarà WebRTC (Trystero); nei test un finto canale in memoria.
import type { NetMessage } from './protocol';

export interface Transport {
  readonly selfId: string;
  // "to" assente = a tutti gli altri
  send(msg: NetMessage, to?: string): void;
  onMessage(cb: (msg: NetMessage, from: string) => void): void;
  onPeerJoin(cb: (peer: string) => void): void;
  onPeerLeave(cb: (peer: string) => void): void;
  leave(): void;
  // false finché non si è raggiunto il punto d'incontro (relay): nessuno potrebbe ancora trovarci.
  // Assente = sempre raggiungibile (test, schede dello stesso browser).
  connected?(): boolean;
  // riprova subito a collegarsi, senza aspettare il prossimo tentativo automatico
  wake?(): void;
}

// Rete finta per i test: i messaggi arrivano in ordine ma non subito (come in rete),
// e passano per JSON, così niente oggetti condivisi per sbaglio tra i dispositivi.
export class FakeNetwork {
  private peers = new Map<string, FakeTransport>();
  private queue: (() => void)[] = [];
  // messaggi in ritardo: arrivano dopo tutti gli altri in viaggio (per provare l'ordine sbagliato)
  private slow: (() => void)[] = [];
  delivered = 0;
  // guasti di rete per i test di continuità: perdere, ripetere o ritardare un messaggio
  fault: ((from: string, to: string, msg: NetMessage) => 'ok' | 'drop' | 'dup' | 'late') | null = null;

  join(id: string): FakeTransport {
    const t = new FakeTransport(id, this);
    for (const other of this.peers.values()) {
      this.later(() => other.emitJoin(id));
      this.later(() => t.emitJoin(other.selfId));
    }
    this.peers.set(id, t);
    return t;
  }

  leave(id: string): void {
    if (!this.peers.delete(id)) return;
    for (const other of this.peers.values()) this.later(() => other.emitLeave(id));
  }

  deliver(from: string, msg: NetMessage, to?: string): void {
    const raw = JSON.stringify(msg);
    for (const [id, peer] of this.peers) {
      if (id === from || (to && id !== to)) continue;
      const kind = this.fault?.(from, id, msg) ?? 'ok';
      if (kind === 'drop') continue;
      const send = () => {
        // chi è uscito nel frattempo non riceve più nulla (quello che si è mandato prima di uscire arriva)
        if (!this.peers.has(id)) return;
        this.delivered++;
        peer.emitMessage(JSON.parse(raw), from);
      };
      if (kind === 'late') this.slow.push(send);
      else this.later(send);
      if (kind === 'dup') this.later(send);
    }
  }

  private later(fn: () => void): void {
    this.queue.push(fn);
  }

  // Consegna tutto quello che è in viaggio (anche i messaggi generati consegnando). Restituisce i passi fatti.
  flush(max = 1_000_000): number {
    let steps = 0;
    while ((this.queue.length || this.slow.length) && steps < max) {
      if (!this.queue.length) this.queue.push(...this.slow.splice(0));
      this.queue.shift()!();
      steps++;
    }
    return steps;
  }
}

export class FakeTransport implements Transport {
  private msgCbs: ((msg: NetMessage, from: string) => void)[] = [];
  private joinCbs: ((peer: string) => void)[] = [];
  private leaveCbs: ((peer: string) => void)[] = [];

  constructor(
    readonly selfId: string,
    private net: FakeNetwork,
  ) {}

  send(msg: NetMessage, to?: string): void {
    this.net.deliver(this.selfId, msg, to);
  }
  onMessage(cb: (msg: NetMessage, from: string) => void): void {
    this.msgCbs.push(cb);
  }
  onPeerJoin(cb: (peer: string) => void): void {
    this.joinCbs.push(cb);
  }
  onPeerLeave(cb: (peer: string) => void): void {
    this.leaveCbs.push(cb);
  }
  leave(): void {
    this.net.leave(this.selfId);
  }
  emitMessage(msg: NetMessage, from: string): void {
    this.msgCbs.forEach((cb) => cb(msg, from));
  }
  emitJoin(peer: string): void {
    this.joinCbs.forEach((cb) => cb(peer));
  }
  emitLeave(peer: string): void {
    this.leaveCbs.forEach((cb) => cb(peer));
  }
}
