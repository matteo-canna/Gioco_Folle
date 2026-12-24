// Un ospite: si presenta all'oste, aspetta l'inizio, manda le sue mosse e mostra lo stato che riceve.
import { actingPlayer, cityRules, ensureCityRules, needsCityCode, type Action, type Appearance, type BoardData, type GameState } from '../engine';
import { PROTOCOL_VERSION, type Member, type NetMessage } from './protocol';
import { cleanLook, cleanName, cleanRematchProposal } from './sanitize';
import { sayText } from './chat';
import type { Transport } from './transport';
import { DEFAULT_BOARD } from '../data/boards';
import { cards } from '../data';
import { validateBoard } from '../engine/boardCheck';
import { CONTENT_VERSION } from '../contracts/cycle2';
import { ACTION_RETRY_MS, MAX_ACTION_RETRIES } from './continuity';
import { CLAIM_WINDOW_MS, compareClaims, extractOwnSecret, HOST_TAKEOVER_MS, type HostClaim, type TakeoverPayload } from './failover';
import { cleanPrivateView } from './privateView';
import type { PrivateSeatView, VersionVerdict } from '../contracts/cycle3';

declare const __BUILD_TIME__: string;
const BUILD = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : undefined;
import { it as italian } from '../i18n/it';
import { t, type MsgKey, type Params } from '../i18n';

// Il motivo nella lingua di chi gioca (la chiave arriva dalla rete: si usa solo se è una frase nota).
function reasonText(msg: { reason: string; key?: MsgKey; p?: Params }): string {
  return msg.key && Object.hasOwn(italian, msg.key) ? t(msg.key, msg.p) : String(msg.reason ?? '');
}

export class GuestRoom {
  state: GameState | null = null;
  seat: number | null = null;
  // ciclo 3: vista privata del proprio posto (privateView.ts), null per chi guarda soltanto
  priv: PrivateSeatView | null = null;
  // ciclo 3: chi ha il sito vecchio quando l'oste chiude per versione diversa
  closedVerdict: VersionVerdict | null = null;
  // reazioni: l'oste ha chiesto di aspettare fino a quest'ora (orologio di questo dispositivo)
  slowUntil = 0;
  onSlowDown: ((retryMs: number) => void) | null = null;
  onPrivate: ((view: PrivateSeatView) => void) | null = null;
  members: Member[] = [];
  // come mi chiama l'oste (per riconoscermi nell'elenco)
  myId = '';
  computers = 0;
  boardId: string = DEFAULT_BOARD;
  ready = false;
  lastError = '';
  // chiuso dall'oste (tavolo pieno, versione diversa, tavolo chiuso)
  closed = '';
  // posti scollegati o mossi dal computer per il tempo scaduto, e tempo per ogni mossa
  offline: number[] = [];
  away: number[] = [];
  limitMs: number | null = null;
  // quando è arrivata l'ultima mossa (per il conto alla rovescia, con l'orologio di questo dispositivo)
  lastMoveAt = 0;
  // proposta di rivincita ricevuta dall'oste a fine partita
  rematch: { accepted: number[]; declined: number[]; pending: number[]; timeoutMs: number; receivedAt: number } | null = null;
  private moves = -1;
  private seq = 0;
  private host: string | null = null;
  onChange: ((prev: GameState | null, next: GameState, action: Action | null) => void) | null = null;
  onLobby: ((members: Member[]) => void) | null = null;
  onError: ((reason: string) => void) | null = null;
  onHostLeft: (() => void) | null = null;
  onPresence: (() => void) | null = null;
  onSaid: ((seat: number, id: string) => void) | null = null;
  onRematch: (() => void) | null = null;
  onBoard: ((boardId: string, board?: BoardData) => void) | null = null;
  // tabellone di chi ospita, se non è uno di quelli del gioco (già controllato)
  private hostBoard = '';
  // l'oste è tornato dopo essere uscito
  onHostBack: (() => void) | null = null;
  // ciclo 5 (B1): questo ospite ha vinto l'elezione per diventare il nuovo oste
  onTakeover: ((payload: TakeoverPayload) => void) | null = null;
  // epoca dell'oste attuale (cresce a ogni cambio d'oste; i messaggi di epoche vecchie si scartano)
  epoch = 0;
  takeoverMs = HOST_TAKEOVER_MS;
  claimWindowMs = CLAIM_WINDOW_MS;
  private hadHost = false;
  private detached = false;
  private lastMoves = -1;
  private hostLeftAt: number | null = null;
  private claim: (HostClaim & { startedAt: number; resent: boolean }) | null = null;
  // ospiti che confermano di aver perso anche loro l'oste: senza almeno uno non si prende la guida
  // (potrebbe essere questo dispositivo ad aver perso la rete, per esempio un telefono bloccato)
  private supporters = new Set<string>();
  // nuovo oste riconosciuto: solo a lui si mandano i propri segreti
  private heir: string | null = null;
  // partita sullo stesso schermo: questo dispositivo è solo un telecomando
  private shared = false;
  // l'oste ha chiuso la pagina a partita in corso: il tavolo può continuare senza di lui
  private hostClosed = false;
  // dispositivi nella stanza e ultima presentazione (per ripresentarsi se si perde)
  private peers = new Set<string>();
  private helloAt = -Infinity;
  // mossa mandata e non ancora confermata da uno stato o da un rifiuto (per riprovare)
  private pending: { action: Action; seq: number; at: number; tries: number } | null = null;

  constructor(
    readonly transport: Transport,
    public name: string,
    public look: Appearance | null = null,
    // resta uguale se la pagina si ricarica: con questa si riprende il proprio posto
    private key = '',
    private now: () => number = () => Date.now(),
  ) {
    transport.onPeerJoin((peer) => {
      if (this.detached) return;
      this.peers.add(peer);
      // ci si presenta a chi entra: risponde solo l'oste
      if (!this.host) this.hello(peer);
    });
    transport.onPeerLeave((peer) => {
      if (this.detached) return;
      this.peers.delete(peer);
      this.supporters.delete(peer);
      if (this.heir === peer) this.heir = null;
      if (this.claim?.peerId === peer) this.claim = null;
      if (peer !== this.host) return;
      // si resta collegati: se l'oste torna (ricaricando la pagina) ci si ripresenta
      this.host = null;
      this.moves = -1;
      this.pending = null;
      this.hostLeftAt = this.now();
      this.claim = null;
      this.onHostLeft?.();
    });
    transport.onMessage((msg, from) => this.receive(msg, from));
  }

  // Scollega i listener senza chiudere il canale (serve quando questo ospite diventa il nuovo oste).
  detach(): void {
    this.detached = true;
  }

  // Vero se l'oste è assente a partita iniziata: si può almeno continuare da soli sul dispositivo.
  get hostGone(): boolean {
    return !!this.state && this.state.phase !== 'gameOver' && !this.host && (!this.closed || this.hostClosed) && !this.shared && this.seat !== null;
  }

  // Vero se questo posto può candidarsi a tenere il tavolo: serve almeno un altro dispositivo.
  get canTakeover(): boolean {
    return this.hostGone && this.peers.size > 0;
  }

  // Avvia subito l'elezione per diventare il nuovo oste (anche prima della scadenza automatica).
  requestTakeover(): boolean {
    if (!this.canTakeover || this.seat === null) return false;
    const nextEpoch = this.epoch + 1;
    const mine: HostClaim = { epoch: nextEpoch, seat: this.seat, moves: Math.max(0, this.lastMoves), peerId: this.transport.selfId };
    if (!this.claim) this.supporters.clear();
    if (!this.claim || compareClaims(mine, this.claim) > 0) {
      this.claim = { ...mine, startedAt: this.now(), resent: false };
    }
    this.transport.send({ t: 'claimHost', epoch: mine.epoch, seat: mine.seat, moves: mine.moves });
    return true;
  }

  private hello(peer: string): void {
    this.helloAt = this.now();
    // i segreti vanno solo al nuovo oste, mai agli altri ospiti
    const mySecret = peer === this.heir ? extractOwnSecret(this.state, this.seat) : undefined;
    this.transport.send(
      {
        t: 'hello',
        v: PROTOCOL_VERSION,
        name: this.name,
        look: this.look,
        key: this.key || undefined,
        content: CONTENT_VERSION,
        ...(BUILD ? { build: BUILD } : {}),
        ...(this.seat !== null ? { seat: this.seat } : {}),
        ...(mySecret ? { mySecret } : {}),
      },
      peer,
    );
  }

  get connected(): boolean {
    return this.host !== null;
  }

  // Millisecondi rimasti a chi è di turno (null: nessun limite, o gioca il computer).
  timeLeft(): number | null {
    // chiamata ogni secondo dalla pagina: ne approfitta per riprovare una mossa rimasta senza risposta
    this.checkPending();
    const s = this.state;
    if (!s || this.limitMs === null || s.phase === 'gameOver' || !this.host) return null;
    const who = actingPlayer(s);
    if (s.players[who].isBot || this.offline.includes(who) || this.away.includes(who)) return null;
    return Math.max(0, this.lastMoveAt + this.limitMs - this.now());
  }

  private receive(msg: NetMessage, from: string): void {
    if (this.detached || !msg || typeof msg !== 'object') return;
    // ciclo 5 (B1): candidatura di un altro ospite quando l'oste manca
    if (msg.t === 'claimHost') {
      if (!Number.isInteger(msg.epoch) || msg.epoch <= this.epoch || !Number.isInteger(msg.seat) || !Number.isInteger(msg.moves)) return;
      // per me l'oste c'è: chi si candida ha perso solo il suo collegamento
      if (this.host) this.transport.send({ t: 'hostAlive', epoch: this.epoch }, from);
      if (!this.canTakeover || this.seat === null) return;
      const incoming: HostClaim = { epoch: msg.epoch, seat: msg.seat, moves: msg.moves, peerId: from };
      if (!this.claim) this.supporters.clear();
      this.supporters.add(from);
      if (!this.claim) {
        const mine: HostClaim = { epoch: msg.epoch, seat: this.seat, moves: Math.max(0, this.lastMoves), peerId: this.transport.selfId };
        const best = compareClaims(incoming, mine) >= 0 ? incoming : mine;
        this.claim = { ...best, startedAt: this.now(), resent: false };
        this.transport.send({ t: 'claimHost', epoch: mine.epoch, seat: mine.seat, moves: mine.moves });
      } else if (compareClaims(incoming, this.claim) > 0) {
        this.claim = { ...incoming, startedAt: this.claim.startedAt, resent: this.claim.resent };
      }
      return;
    }
    if (msg.t === 'hostAlive') {
      if (this.host || !Number.isInteger(msg.epoch) || msg.epoch < this.epoch) return;
      this.claim = null;
      if (this.hostLeftAt !== null) this.hostLeftAt = this.now();
      return;
    }
    // scarta messaggi di un vecchio oste tornato dopo un cambio d'oste
    if (msg.t === 'welcome' || msg.t === 'state' || msg.t === 'presence') {
      const msgEpoch = msg.epoch ?? 0;
      if (msgEpoch < this.epoch) return;
      // finché il mio oste c'è si resta con lui: se cede la guida esce, e allora si segue il nuovo
      if (msgEpoch > this.epoch && this.host && from !== this.host) return;
      if (msgEpoch > this.epoch) {
        const known = this.heir === from;
        this.heir = from;
        this.epoch = msgEpoch;
        this.claim = null;
        this.hostLeftAt = null;
        if (msg.t === 'presence') {
          // nuovo oste già attivo: ci presentiamo subito con il nostro posto e i nostri segreti
          this.host = null;
          this.moves = -1;
          this.pending = null;
          this.hello(from);
          return;
        }
        if (msg.t === 'welcome' || msg.t === 'state') {
          this.host = from;
          this.moves = -1;
          this.pending = null;
          this.hostReturned();
          // si era presentato senza segreti: ora che il nuovo oste è riconosciuto li riceve
          if (!known && extractOwnSecret(this.state, this.seat)) this.hello(from);
          if (this.hadHost) this.onHostBack?.();
          this.hadHost = true;
        }
      }
    }
    // l'oste è chi manda la lista del tavolo o il posto
    if ((msg.t === 'lobby' || msg.t === 'welcome') && !this.host) {
      this.host = from;
      this.hostLeftAt = null;
      this.claim = null;
      this.hostReturned();
      if (this.hadHost) this.onHostBack?.();
      this.hadHost = true;
    }
    if (from !== this.host) return;
    switch (msg.t) {
      case 'lobby':
        // anche quello che manda l'oste finisce nella pagina: nomi e colori si ripuliscono
        this.members = msg.members.map((m, i) => ({ ...m, name: cleanName(m.name, t('setup.playerN', { n: i + 1 })), look: m.look ? cleanLook(m.look, i) : null }));
        if (typeof msg.you === 'string') this.myId = msg.you;
        this.computers = msg.computers;
        this.syncBoard(msg.boardId, msg.board);
        this.onLobby?.(this.members);
        return;
      case 'welcome':
        if (msg.seat !== this.seat) this.priv = null;
        this.seat = msg.seat;
        this.syncBoard(msg.boardId, msg.board);
        return;
      case 'presence':
        this.offline = Array.isArray(msg.offline) ? msg.offline.filter(Number.isInteger) : [];
        this.away = Array.isArray(msg.away) ? msg.away.filter(Number.isInteger) : [];
        this.limitMs = typeof msg.limitMs === 'number' && msg.limitMs > 0 ? msg.limitMs : null;
        this.shared = msg.shared === true;
        this.onPresence?.();
        return;
      case 'state': {
        // conferma anche gli stati già visti: l'oste smette di rimandarli
        this.transport.send({ t: 'ack', seq: msg.n, host: from }, from);
        this.pending = null;
        if (msg.n <= this.moves) return;
        this.syncBoard(msg.boardId);
        const prev = this.state;
        msg.state.players.forEach((p, i) => {
          p.name = cleanName(p.name, t('setup.playerN', { n: i + 1 }));
          if (p.appearance) p.appearance = cleanLook(p.appearance, i);
        });
        this.moves = msg.n;
        if (msg.n > this.lastMoves) this.lastMoves = msg.n;
        if (msg.action || !prev) this.lastMoveAt = this.now();
        if (msg.state.phase !== 'gameOver') this.rematch = null;
        this.state = msg.state;
        if (msg.priv !== undefined) this.takePrivate(msg.priv);
        this.onChange?.(prev, msg.state, msg.action);
        // regole della campagna: il loro pezzo serve anche a chi guarda (affitti con i progetti)
        if (needsCityCode(msg.state.rules) && !cityRules()) {
          const shown = msg.state;
          void ensureCityRules().then(() => {
            if (this.state === shown) this.onChange?.(prev, shown, null);
          });
        }
        return;
      }
      case 'private':
        this.takePrivate(msg.view);
        return;
      case 'rematch': {
        const clean = cleanRematchProposal(msg, this.state?.players.length);
        if (!clean) return;
        this.rematch = { ...clean, receivedAt: this.now() };
        this.onRematch?.();
        return;
      }
      case 'said':
        if (Number.isInteger(msg.seat) && sayText(msg.id) && this.state && msg.seat >= 0 && msg.seat < this.state.players.length) this.onSaid?.(msg.seat, msg.id);
        return;
      case 'rejected':
        if (this.pending && msg.seq === this.pending.seq) this.pending = null;
        this.lastError = reasonText(msg);
        this.onError?.(this.lastError);
        return;
      case 'slowDown': {
        const ms = Math.min(Math.max(Number(msg.retryMs) || 0, 0), 60_000);
        this.slowUntil = this.now() + ms;
        this.onSlowDown?.(ms);
        return;
      }
      case 'bye':
        if (msg.verdict === 'guestOld' || msg.verdict === 'hostOld' || msg.verdict === 'incompatible' || msg.verdict === 'same') this.closedVerdict = msg.verdict;
        this.closed = reasonText(msg);
        this.hostClosed = msg.key === 'net.closed' && !!this.state && this.state.phase !== 'gameOver';
        this.onError?.(this.closed);
        return;
    }
  }

  // L'oste che aveva chiuso la pagina è tornato (o ce n'è uno nuovo): il tavolo è di nuovo aperto.
  private hostReturned(): void {
    if (this.hostClosed) this.closed = '';
    this.hostClosed = false;
  }

  // Vista privata arrivata (con lo stato o da sola): solo del proprio posto, mai più vecchia.
  private takePrivate(raw: unknown): void {
    const view = cleanPrivateView(raw, this.seat);
    if (!view || (this.priv && view.n < this.priv.n)) return;
    this.priv = view;
    this.onPrivate?.(view);
  }

  // "raw" arriva da un altro dispositivo: si controlla come un tabellone importato.
  private syncBoard(boardId: string | undefined, raw?: unknown): void {
    if (typeof boardId !== 'string' || !boardId) return;
    const check = raw === undefined ? null : validateBoard(raw, cards);
    const board = check?.ok ? check.data : undefined;
    const print = board ? JSON.stringify(board) : '';
    if (boardId === this.boardId && (!board || print === this.hostBoard)) return;
    this.boardId = boardId;
    this.hostBoard = print;
    this.onBoard?.(boardId, board);
  }

  setReady(ready: boolean): void {
    this.ready = ready;
    if (this.host) this.transport.send({ t: 'ready', ready, name: this.name, look: this.look }, this.host);
  }

  send(action: Action): void {
    if (!this.host) return;
    this.lastError = '';
    const seq = ++this.seq;
    this.pending = { action, seq, at: this.now(), tries: 1 };
    this.transport.send({ t: 'action', action, seq }, this.host);
  }

  // Mossa senza risposta da troppo: si rimanda con lo stesso numero (l'oste non la rifà due volte).
  // Controlla anche l'elezione di un nuovo oste se quello precedente non torna. Vero se ha rimandato una mossa.
  checkPending(): boolean {
    this.checkFailover();
    // ciclo 3: senza risposta dell'oste (presentazione persa per strada) ci si ripresenta
    if (!this.host && (!this.closed || this.hostClosed) && !this.claim && this.peers.size && this.now() - this.helloAt >= ACTION_RETRY_MS) for (const peer of this.peers) this.hello(peer);
    const p = this.pending;
    if (!p || !this.host || this.now() - p.at < ACTION_RETRY_MS) return false;
    if (p.tries >= MAX_ACTION_RETRIES) {
      this.pending = null;
      this.transport.send({ t: 'resend', from: this.moves, host: this.host }, this.host);
      return false;
    }
    p.tries++;
    p.at = this.now();
    this.transport.send({ t: 'action', action: p.action, seq: p.seq }, this.host);
    return true;
  }

  // Ciclo 5 (B1): controlla se è il momento di eleggere un nuovo oste o concludere l'elezione.
  checkFailover(): boolean {
    if (this.detached || !this.canTakeover || this.seat === null) return false;
    const now = this.now();
    if (!this.claim) {
      if (this.hostLeftAt !== null && now - this.hostLeftAt >= this.takeoverMs) {
        return this.requestTakeover();
      }
      return false;
    }
    const elapsed = now - this.claim.startedAt;
    // A metà finestra rimanda una volta la propria candidatura contro eventuali pacchetti persi.
    if (!this.claim.resent && elapsed >= Math.floor(this.claimWindowMs / 2)) {
      this.claim.resent = true;
      this.transport.send({ t: 'claimHost', epoch: this.claim.epoch, seat: this.seat, moves: Math.max(0, this.lastMoves) });
    }
    if (elapsed < this.claimWindowMs) return false;
    const winner = this.claim;
    this.claim = null;
    // nessun altro conferma che l'oste manca: probabilmente è caduta la rete di questo dispositivo
    if (!this.supporters.size) {
      this.hostLeftAt = now;
      return false;
    }
    if (winner.peerId === this.transport.selfId) {
      this.epoch = winner.epoch;
      this.hostLeftAt = null;
      this.onTakeover?.({
        epoch: winner.epoch,
        state: this.state!,
        moves: Math.max(0, this.lastMoves),
        hostSeat: this.seat,
        boardId: this.boardId,
        limitMs: this.limitMs,
        peers: [...this.peers],
      });
      return true;
    }
    // Ha vinto un altro ospite: ci presentiamo subito a lui con il nostro posto e i nostri segreti.
    this.heir = winner.peerId;
    this.hello(winner.peerId);
    // Se il vincitore non risponde entro un altro turno d'attesa, si potrà ritentare.
    this.hostLeftAt = now;
    return false;
  }

  // Falso se l'oste ha chiesto di aspettare (troppe reazioni di fila): l'interfaccia lo mostra.
  say(id: string): boolean {
    if (this.now() < this.slowUntil) return false;
    if (this.host && this.seat !== null) this.transport.send({ t: 'say', id }, this.host);
    return true;
  }

  // Risponde alla proposta di rivincita dell'oste ("Ci sto" / "No, grazie").
  replyRematch(accept: boolean): void {
    if (this.host && this.seat !== null) this.transport.send({ t: 'rematchReply', accept: !!accept }, this.host);
  }

  leave(): void {
    this.transport.leave();
  }
}
