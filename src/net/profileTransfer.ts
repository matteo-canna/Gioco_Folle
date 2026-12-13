// Profilo su un altro dispositivo (ciclo 3, L9): profilo, carriera e collezione, campagna,
// specializzazioni, sfide e regole salvate passano da un dispositivo all'altro con un QR, senza
// file e senza server (WebRTC diretto con Trystero, come le partite online).
//
// Passi (codici in TransferCode):
//  1. i due dispositivi entrano nella stessa stanza (codice nel QR, link "#trasferisci=<codice>"):
//     'waiting' finché l'altro non arriva, poi 'connected' (o 'versionMismatch');
//  2. ENTRAMBI confermano (confirm): prima di questo non parte nessun dato;
//  3. chi manda spedisce il file ('sent'); chi riceve vede l'anteprima ('preview', con il
//     riassunto di previewImport) oppure 'nothingNew' / 'invalid' / 'future';
//  4. chi riceve conferma di nuovo e importa con applyImport ('applied'); chi manda riceve
//     l'esito ('applied' o 'nothingNew'). decline in qualunque momento: 'declined' per tutti e due.
// Rifare lo stesso passaggio non somma due volte (impronte già importate): 'nothingNew'.
// Dopo il primo dispositivo collegato, gli altri che entrano nella stanza sono ignorati.
import type { ImportSummary } from '../contracts/cycle2';
import type { TransferCode, TransferStatus } from '../contracts/cycle3';
import { applyImport, loadImported, previewImport, type ImportPreview, type ProgressOps, type SaveBundle } from '../progression/saveBundle';
import { safeWrite, type StorageLike } from '../progression/safeStore';
import type { Transport } from './transport';

export type { TransferCode, TransferStatus };

// Versione dei messaggi del passaggio (diversa da quella delle partite).
export const TRANSFER_VERSION = 1;
// Dopo quanto, senza l'altro dispositivo o senza risposta, si rinuncia.
export const TRANSFER_TIMEOUT_MS = 120_000;
// Il file non può superare questa dimensione (un profilo pieno sta sotto i 200 KB).
export const MAX_TRANSFER_BYTES = 1_000_000;
// Regole salvate: stessi limiti di src/ui/myRules.ts.
export const MAX_RULES = 6;
const RULES_KEY = 'sdrogopoli-regole-salvate';

export type TransferMessage =
  | { t: 'tx-hello'; v: number; role: 'sender' | 'receiver' }
  | { t: 'tx-ok' }
  | { t: 'tx-data'; file: string; rules?: unknown[] }
  | { t: 'tx-result'; code: 'applied' | 'nothingNew' | 'invalid' | 'future' }
  | { t: 'tx-no' };

// Codice della stanza: 10 caratteri senza lettere che si confondono.
export function transferCode(random: () => number = () => (typeof crypto !== 'undefined' ? crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 : Math.random())): string {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += abc[Math.floor(random() * abc.length)];
  return s;
}

export const TRANSFER_HASH = '#trasferisci=';

export function transferLink(base: string, code: string): string {
  return base.replace(/#.*$/, '') + TRANSFER_HASH + code;
}

// Codice dal link (null se l'indirizzo non è un passaggio di profilo).
export function parseTransferHash(hash: string): string | null {
  if (!hash.startsWith(TRANSFER_HASH)) return null;
  const code = hash.slice(TRANSFER_HASH.length);
  return /^[a-z0-9]{6,24}$/.test(code) ? code : null;
}

interface Timers {
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  timeoutMs?: number;
}

type Channel = {
  send(msg: TransferMessage, to?: string): void;
  onMessage(cb: (msg: TransferMessage, from: string) => void): void;
  onPeerJoin(cb: (peer: string) => void): void;
  onPeerLeave(cb: (peer: string) => void): void;
  leave(): void;
};

// Parte comune ai due lati: stanza, compagno, conferme, tempo massimo.
abstract class TransferSide {
  status: TransferStatus = { code: 'waiting' };
  protected peer: string | null = null;
  protected iConfirmed = false;
  protected theyConfirmed = false;
  private cbs: ((s: TransferStatus) => void)[] = [];
  private timer: unknown = null;
  protected ch: Channel;
  private setTimer: NonNullable<Timers['setTimer']>;
  private clearTimer: NonNullable<Timers['clearTimer']>;
  private timeoutMs: number;

  constructor(
    transport: Transport,
    protected role: 'sender' | 'receiver',
    timers: Timers = {},
  ) {
    this.ch = transport as unknown as Channel;
    this.setTimer = timers.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = timers.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
    this.timeoutMs = timers.timeoutMs ?? TRANSFER_TIMEOUT_MS;
    this.ch.onPeerJoin((p) => {
      if (!this.peer && !this.finished) this.ch.send({ t: 'tx-hello', v: TRANSFER_VERSION, role: this.role }, p);
    });
    this.ch.onPeerLeave((p) => {
      if (p === this.peer && !this.finished) {
        // l'altro è uscito prima della fine: si torna ad aspettare (un'altra scansione del QR)
        this.peer = null;
        this.iConfirmed = this.theyConfirmed = false;
        this.set('waiting');
      }
    });
    this.ch.onMessage((m, from) => this.receive(m, from));
    this.arm();
  }

  get finished(): boolean {
    return ['applied', 'nothingNew', 'declined', 'invalid', 'future', 'timeout', 'versionMismatch'].includes(this.status.code);
  }

  onStatus(cb: (s: TransferStatus) => void): void {
    this.cbs.push(cb);
  }

  protected set(code: TransferCode, summary?: ImportSummary): void {
    this.status = summary ? { code, summary } : { code };
    if (this.finished) this.disarm();
    else this.arm();
    for (const cb of this.cbs) cb(this.status);
  }

  private arm(): void {
    this.disarm();
    this.timer = this.setTimer(() => {
      this.timer = null;
      if (!this.finished) this.set('timeout');
    }, this.timeoutMs);
  }

  private disarm(): void {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }

  // Rifiuto: nessun dato (altro) parte e l'altro dispositivo lo sa.
  decline(): void {
    if (this.finished) return;
    if (this.peer) this.ch.send({ t: 'tx-no' }, this.peer);
    this.set('declined');
  }

  // Esce dalla stanza (a passaggio finito o chiudendo la finestra).
  close(): void {
    this.disarm();
    this.ch.leave();
  }

  private receive(m: TransferMessage, from: string): void {
    if (!m || typeof m !== 'object' || this.finished) return;
    if (m.t === 'tx-hello') {
      if (this.peer && this.peer !== from) return;
      if (m.role === this.role) return;
      if (m.v !== TRANSFER_VERSION) {
        this.ch.send({ t: 'tx-hello', v: TRANSFER_VERSION, role: this.role }, from);
        this.set('versionMismatch');
        return;
      }
      const first = !this.peer;
      this.peer = from;
      // si risponde una volta, così anche l'altro sa che siamo qui
      if (first) {
        this.ch.send({ t: 'tx-hello', v: TRANSFER_VERSION, role: this.role }, from);
        this.set('connected');
      }
      return;
    }
    if (from !== this.peer) return;
    if (m.t === 'tx-no') {
      this.set('declined');
      return;
    }
    this.handle(m);
  }

  protected abstract handle(m: TransferMessage): void;
}

// Il dispositivo che ha il profilo da passare.
export class ProfileSender extends TransferSide {
  constructor(
    transport: Transport,
    private bundleText: string,
    timers: Timers & { rules?: unknown[] } = {},
  ) {
    super(transport, 'sender', timers);
    this.rules = timers.rules;
  }

  private rules: unknown[] | undefined;
  private sentData = false;

  // Conferma: "sì, passa il mio profilo a quel dispositivo".
  confirm(): void {
    if (!this.peer || this.finished || this.iConfirmed) return;
    this.iConfirmed = true;
    this.ch.send({ t: 'tx-ok' }, this.peer);
    this.maybeSend();
  }

  private maybeSend(): void {
    if (!this.iConfirmed || !this.theyConfirmed || this.sentData || !this.peer) return;
    if (this.bundleText.length > MAX_TRANSFER_BYTES) {
      this.ch.send({ t: 'tx-no' }, this.peer);
      this.set('invalid');
      return;
    }
    this.sentData = true;
    this.ch.send({ t: 'tx-data', file: this.bundleText, ...(this.rules ? { rules: this.rules } : {}) }, this.peer);
    this.set('sent');
  }

  protected handle(m: TransferMessage): void {
    if (m.t === 'tx-ok') {
      this.theyConfirmed = true;
      this.maybeSend();
    } else if (m.t === 'tx-result' && this.sentData) {
      this.set(m.code === 'applied' ? 'applied' : m.code === 'nothingNew' ? 'nothingNew' : m.code === 'future' ? 'future' : 'invalid');
    }
  }
}

export interface ReceiverOptions<P> extends Timers {
  // profilo e progressi di questo dispositivo
  mine: SaveBundle<P>;
  ops: ProgressOps<P>;
  store: StorageLike | null | undefined;
  // chiave del profilo (KEYS.profile in prefs.ts)
  progressKey?: string;
  // regole salvate di questo dispositivo (già lette con parseMyRules); assente = non si toccano
  rules?: { name: string; fields: Record<string, string | boolean> }[];
}

// Unione delle regole salvate: per nome, a parità di nome restano le mie, al massimo 6.
export function mergeRules(mine: { name: string; fields: Record<string, string | boolean> }[], theirs: unknown[]): { list: typeof mine; added: number } {
  const names = new Set(mine.map((r) => r.name.toLowerCase()));
  const list = [...mine];
  let added = 0;
  for (const r of theirs) {
    if (list.length >= MAX_RULES) break;
    const o = r as { name?: unknown; fields?: unknown };
    if (!o || typeof o.name !== 'string' || !o.name.trim() || !o.fields || typeof o.fields !== 'object') continue;
    const name = o.name.trim().slice(0, 30);
    if (names.has(name.toLowerCase())) continue;
    const fields = Object.fromEntries(Object.entries(o.fields as Record<string, unknown>).filter(([k, v]) => /^[a-zA-Z]{1,24}$/.test(k) && (typeof v === 'boolean' || (typeof v === 'string' && v.length <= 40)))) as Record<string, string | boolean>;
    list.push({ name, fields });
    names.add(name.toLowerCase());
    added++;
  }
  return { list, added };
}

// Il dispositivo che riceve il profilo.
export class ProfileReceiver<P> extends TransferSide {
  private preview: ImportPreview<P> | null = null;
  private incomingRules: { list: NonNullable<ReceiverOptions<P>['rules']>; added: number } | null = null;
  // scritture fatte importando (per le prove e per il messaggio di errore)
  results: ReturnType<typeof applyImport>;

  constructor(
    transport: Transport,
    private opts: ReceiverOptions<P>,
  ) {
    super(transport, 'receiver', opts);
    this.results = [];
  }

  // Prima conferma: "sì, ricevo da quel dispositivo". Seconda (con l'anteprima): "importa".
  confirm(): void {
    if (!this.peer || this.finished) return;
    if (this.status.code === 'preview') {
      this.apply();
      return;
    }
    if (this.iConfirmed) return;
    this.iConfirmed = true;
    this.ch.send({ t: 'tx-ok' }, this.peer);
  }

  protected handle(m: TransferMessage): void {
    if (m.t === 'tx-ok') this.theyConfirmed = true;
    else if (m.t === 'tx-data') {
      // dati prima delle conferme o ripetuti: si ignorano
      if (!this.iConfirmed || !this.theyConfirmed || this.preview) return;
      if (typeof m.file !== 'string' || m.file.length > MAX_TRANSFER_BYTES) return this.finish('invalid');
      const prev = previewImport(this.opts.mine, m.file, this.opts.ops, loadImported(this.opts.store));
      const rules = this.opts.rules && Array.isArray(m.rules) ? mergeRules(this.opts.rules, m.rules) : null;
      if (prev.summary.code === 'invalid' || prev.summary.code === 'future') return this.finish(prev.summary.code);
      this.preview = prev;
      this.incomingRules = rules && rules.added ? rules : null;
      if (!prev.merged && !this.incomingRules) return this.finish('nothingNew', prev.summary);
      const summary: ImportSummary = { ...prev.summary, adds: { ...prev.summary.adds, ...(this.incomingRules ? { rules: this.incomingRules.added } : {}) } };
      this.set('preview', summary);
    }
  }

  private finish(code: 'invalid' | 'future' | 'nothingNew' | 'applied', summary?: ImportSummary): void {
    if (this.peer) this.ch.send({ t: 'tx-result', code }, this.peer);
    this.set(code, summary);
  }

  private apply(): void {
    const p = this.preview!;
    const summary = this.status.summary;
    this.results = p.merged ? applyImport(this.opts.store, p, this.opts.progressKey ?? 'sdrogopoli-profilo', loadImported(this.opts.store)) : [];
    if (this.incomingRules) this.results.push(safeWrite(this.opts.store, RULES_KEY, JSON.stringify(this.incomingRules.list)));
    const ok = this.results.every((r) => r.code === 'ok' || r.code === 'unchanged');
    this.finish(ok ? 'applied' : 'invalid', summary);
  }
}
