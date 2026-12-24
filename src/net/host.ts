// L'oste: raccoglie chi entra al tavolo, avvia la partita, controlla che ogni mossa arrivi da chi
// deve giocare e manda lo stato a tutti. Muove il computer per i posti dei computer, per chi si è
// scollegato e per chi ha lasciato scadere il tempo della mossa.
import { actingPlayer, applyAction, isSeatAction, type SeatAction, BOT_STYLES, chooseBotAction, createGame, openRound, RuleError, type Action, type Appearance, type BoardData, type GameContext, type GameRules, type GameState, type PlayerSetup } from '../engine';
import { boardForGuests, DEFAULT_BOARD } from '../data/boards';
import { MAX_SEATS, PROTOCOL_VERSION, REMATCH_TIMEOUT_MS, type Member, type NetMessage } from './protocol';
import { cleanLook, cleanName, cleanRematchReply, uniqueColors } from './sanitize';
import { FLOOD_BURST, FLOOD_EVERY_MS, RateLimiter, SAY_BURST, SAY_EVERY_MS, SAY_GAP_MS, sayText } from './chat';
import type { Transport } from './transport';
import { CONTENT_VERSION } from '../contracts/cycle2';
import { compareVersions, publicSnapshot, SeqWindow, versionCheck } from './continuity';
import { applySeatSecret, compareClaims, rebuildHostState, type SeatSecret } from './failover';
import { privateView, type PrivateExtras } from './privateView';
import type { PrivateSeatView } from '../contracts/cycle3';
import { rematchSetup } from '../ui/session';
import { format, t, type Message } from '../i18n';

// Motivo di un rifiuto: testo italiano per chi ha una versione vecchia, chiave per tradurlo.
function why(m: Message): { reason: string; key: Message['k']; p?: Message['p'] } {
  return { reason: format('it', m.k, m.p), key: m.k, p: m.p };
}

export { MAX_SEATS };

// Quello che serve per riprendere il tavolo dopo aver ricaricato la pagina.
export interface HostSnapshot {
  state: GameState;
  moves: number;
  keys: [string, number][];
  limitMs: number | null;
  hostSeat?: number;
  boardId?: string;
  // partita sullo stesso schermo con i telefoni collegati col QR (startLocal)
  phoneSeats?: number[];
  // ciclo 5 (B1): epoca dell'oste (cresce a ogni cambio d'oste, evita due partite parallele)
  epoch?: number;
}

export class HostRoom {
  // prima dell'inizio: chi è al tavolo (l'oste è il primo)
  members: Member[];
  computers = 0;
  // durante la partita: posto di ogni dispositivo collegato (chiave: id del dispositivo)
  private seats = new Map<string, number>();
  // chiave di ogni dispositivo (resta uguale se ricarica la pagina) e posto di ogni chiave
  private keyOfPeer = new Map<string, string>();
  private seatOfKey = new Map<string, number>();
  // posti mossi dal computer perché il tempo è scaduto, finché la persona non torna a giocare
  readonly away = new Set<number>();
  // tempo per ogni mossa (null = senza limite)
  limitMs: number | null = null;
  private lastMoveAt = 0;
  state: GameState | null = null;
  hostSeat = 0;
  boardId: string;
  moves = 0;
  // ciclo 5 (B1): epoca corrente dell'oste (0 all'inizio, cresce a ogni cambio d'oste)
  epoch = 0;
  private detached = false;
  // posti con obiettivo segreto provvisorio dopo un cambio d'oste (rimpiazzato quando il posto rientra)
  private placeholderGoals = new Set<number>();
  // chiamato se un oste più recente prende la guida (evita due partite parallele)
  onDemoted: ((newHost: string, newEpoch: number) => void) | null = null;
  // proposta di rivincita in corso a fine partita (null se non c'è)
  rematch: { accepted: Set<number>; declined: Set<number>; pending: Set<number>; startedAt: number; seed: number } | null = null;
  onChange: ((prev: GameState | null, next: GameState, action: Action | null) => void) | null = null;
  onLobby: ((members: Member[]) => void) | null = null;
  onSaid: ((seat: number, id: string) => void) | null = null;
  onRematch: (() => void) | null = null;
  // Ciclo 3: dati in più per la vista privata di un posto (previsione, consiglio, idee di scambio).
  // Senza, la vista ha solo i dati del motore. false spegne del tutto le viste private.
  privateExtras: ((state: GameState, seat: number) => PrivateExtras) | null | false = null;
  private lastSay = new Map<number, number>();
  // ciclo 3: limiti per chi manda troppo (reazioni per posto, tutti i messaggi per dispositivo)
  private sayLimit = new RateLimiter(SAY_BURST, SAY_EVERY_MS);
  private flood = new RateLimiter(FLOOD_BURST, FLOOD_EVERY_MS);
  // messaggi scartati perché arrivati troppo in fretta (per le prove e la diagnosi)
  dropped = 0;
  // conferme, doppioni e chi guarda soltanto (continuity.ts)
  private seqs = new SeqWindow();
  // chiavi dei dispositivi tolti dal tavolo da chi l'ha creato: non rientrano
  private banned = new Set<string>();
  private watchers = new Set<string>();
  // Partita sullo stesso schermo con i telefoni come telecomandi (QR): i posti dei telefoni li
  // giocano i telefoni, tutti gli altri posti di persone li gioca questo schermo (anche quelli di
  // un telefono scollegato, finché non torna). null = tavolo online normale.
  phoneSeats: Set<number> | null = null;

  constructor(
    private transport: Transport,
    private ctx: GameContext,
    name: string,
    look: Appearance | null,
    private now: () => number = () => Date.now(),
    boardId: string = DEFAULT_BOARD,
  ) {
    this.boardId = boardId;
    this.members = [{ id: 'oste', name: cleanName(name, t('online.hostName')), look, ready: true, host: true }];
    transport.onMessage((msg, from) => this.receive(msg, from));
    transport.onPeerLeave((peer) => this.left(peer));
    transport.onPeerJoin((peer) => {
      if (this.detached || !this.started) return;
      // se l'oste originale rientra dopo un cambio d'oste, scopre subito la nuova epoca e cede la guida
      if (this.epoch > 0) this.publishPresence(peer);
    });
  }

  // Scollega i listener senza chiudere il canale (serve se questo oste cede la guida).
  detach(): void {
    this.detached = true;
  }

  // Questo oste ha ceduto la guida: esce dal canale senza dire che il tavolo è chiuso.
  leave(): void {
    this.detach();
    this.transport.leave();
  }

  get started(): boolean {
    return this.state !== null;
  }

  setBoard(boardId: string, boardData: BoardData): void {
    if (this.started) return;
    this.boardId = boardId;
    this.ctx.board = boardData;
    this.publishLobby();
  }

  // Il tabellone per gli altri dispositivi: l'id e, se loro non possono averlo, anche i dati.
  private boardInfo(): { boardId: string; board?: BoardData } {
    const board = boardForGuests(this.boardId, this.ctx.board);
    return { boardId: this.boardId, ...(board ? { board } : {}) };
  }

  setComputers(n: number): void {
    this.computers = Math.max(0, Math.min(n, MAX_SEATS - this.members.length));
    this.publishLobby();
  }

  setHostProfile(name: string, look: Appearance | null): void {
    this.members[0] = { ...this.members[0], name: cleanName(name, t('online.hostName')), look };
    this.publishLobby();
  }

  // Chi ha creato il tavolo cambia nome o personaggio di un ospite prima dell'inizio.
  editMember(id: string, change: { name?: string; look?: Appearance | null }): boolean {
    const i = this.members.findIndex((m) => m.id === id);
    const m = this.members[i];
    if (!m || this.started) return false;
    if (m.host) {
      this.setHostProfile(change.name ?? m.name, change.look !== undefined ? change.look : m.look);
      return true;
    }
    if (change.name !== undefined) m.name = cleanName(change.name, m.name);
    if (change.look !== undefined) m.look = change.look ? cleanLook(change.look, i) : m.look;
    m.byHost = true;
    this.publishLobby();
    return true;
  }

  // Chi ha creato il tavolo toglie un ospite prima dell'inizio: il dispositivo esce e non rientra.
  kick(id: string): boolean {
    const m = this.members.find((x) => x.id === id);
    if (!m || m.host || this.started) return false;
    const key = this.keyOfPeer.get(id);
    if (key !== undefined) this.banned.add(key);
    this.transport.send({ t: 'bye', ...why({ k: 'net.removed' }) }, id);
    this.members = this.members.filter((x) => x !== m);
    this.publishLobby();
    return true;
  }

  private publishLobby(): void {
    if (this.started) return;
    // a ciascuno il suo: così ognuno sa quale riga dell'elenco è la sua
    for (const m of this.members) {
      if (!m.host) this.transport.send({ t: 'lobby', members: this.members, computers: this.computers, you: m.id, ...this.boardInfo() }, m.id);
    }
    this.onLobby?.(this.members);
  }

  // Stato a un dispositivo: ognuno vede solo i suoi segreti (publicSnapshot).
  private sendState(peer: string, action: Action | null): void {
    if (!this.state) return;
    const seat = this.seats.get(peer) ?? null;
    // la vista privata va solo a chi siede a quel posto (mai a chi guarda), dentro lo stato
    const priv = this.privateFor(seat);
    this.transport.send({ t: 'state', state: publicSnapshot(this.state, seat), n: this.moves, action, boardId: this.boardId, ...(priv ? { priv } : {}), ...(this.epoch > 0 ? { epoch: this.epoch } : {}) }, peer);
    this.seqs.sent(peer, this.now());
  }

  // Vista privata di un posto (null per chi guarda o con le viste spente).
  private privateFor(seat: number | null): PrivateSeatView | null {
    if (seat === null || this.privateExtras === false || !this.state?.players[seat]) return null;
    let extra: PrivateExtras = {};
    try {
      extra = this.privateExtras?.(this.state, seat) ?? {};
    } catch {
      extra = {};
    }
    return privateView(this.state, this.ctx, seat, this.moves, extra);
  }

  // Manda di nuovo la vista privata ai dispositivi seduti (tutti o solo `seat`), per esempio quando
  // la previsione calcolata in background è pronta. Restituisce a quanti dispositivi è andata.
  refreshPrivate(seat?: number): number {
    let sent = 0;
    for (const [peer, s] of this.seats) {
      if (seat !== undefined && s !== seat) continue;
      const view = this.privateFor(s);
      if (!view) continue;
      this.transport.send({ t: 'private', view }, peer);
      sent++;
    }
    return sent;
  }

  // Stato a tutti i dispositivi collegati (seduti e spettatori).
  private broadcastState(action: Action | null): void {
    for (const peer of new Set([...this.seats.keys(), ...this.watchers])) this.sendState(peer, action);
  }

  // Rimanda l'ultimo stato a chi non l'ha confermato in tempo. Solo agli ospiti che confermano
  // (le versioni prima del ciclo 2 non confermano mai: a loro non si rimanda niente).
  resendStale(): string[] {
    if (!this.state) return [];
    const peers = [...new Set([...this.seats.keys(), ...this.watchers])].filter((p) => this.seqs.acknowledged(p) >= 0);
    const stale = this.seqs.stale(peers, this.moves, this.now());
    for (const p of stale) this.sendState(p, null);
    return stale;
  }

  // Posti di persone senza nessun dispositivo collegato.
  offlineSeats(): number[] {
    if (!this.state) return [];
    const taken = new Set(this.seats.values());
    // sullo stesso schermo solo i posti dei telefoni possono essere "scollegati"
    if (this.phoneSeats) return [...this.phoneSeats].filter((s) => !taken.has(s));
    return this.state.players.filter((p) => p.id !== this.hostSeat && !p.isBot && !taken.has(p.id)).map((p) => p.id);
  }

  private publishPresence(to?: string): void {
    if (!this.started) return;
    this.transport.send({ t: 'presence', offline: this.offlineSeats(), away: [...this.away], limitMs: this.limitMs, ...(this.epoch > 0 ? { epoch: this.epoch, hostSeat: this.hostSeat } : {}), ...(this.phoneSeats ? { shared: true } : {}) }, to);
  }

  private left(peer: string): void {
    if (this.detached) return;
    if (!this.started) {
      this.members = this.members.filter((m) => m.id !== peer);
      this.computers = Math.min(this.computers, MAX_SEATS - this.members.length);
      this.publishLobby();
      return;
    }
    this.watchers.delete(peer);
    this.seqs.forgetAck(peer);
    const oldSeat = this.seats.get(peer);
    if (!this.seats.delete(peer)) return;
    if (this.rematch && oldSeat !== undefined && this.rematch.pending.delete(oldSeat)) {
      this.rematch.declined.add(oldSeat);
      if (this.rematch.pending.size === 0) {
        this.launchRematch();
        return;
      }
      this.publishRematch();
    }
    // il posto resta a chi rientra con la stessa chiave; intanto lo muove il computer
    this.publishPresence();
    this.onChange?.(this.state, this.state!, null);
  }

  private receive(msg: NetMessage, from: string): void {
    if (this.detached || !msg || typeof msg !== 'object') return;
    // ciclo 5 (B1): se arriva un messaggio da un oste con epoca più nuova (o pari ma vincitore),
    // questo oste cede subito la guida per evitare due partite parallele.
    if (msg.t === 'presence' || msg.t === 'welcome' || msg.t === 'state' || msg.t === 'claimHost') {
      // coi telefoni del QR la partita è di questo schermo: nessuno può prenderne la guida
      if (this.phoneSeats) return;
      const otherEpoch = msg.epoch ?? 0;
      const otherSeat = msg.t === 'presence' && typeof msg.hostSeat === 'number' ? msg.hostSeat : -1;
      if (msg.t !== 'claimHost' && otherEpoch > this.epoch) {
        this.detach();
        this.onDemoted?.(from, otherEpoch);
        return;
      }
      if (otherEpoch === this.epoch && otherEpoch > 0 && msg.t === 'presence' && otherSeat >= 0) {
        const beat = compareClaims(
          { epoch: otherEpoch, seat: otherSeat, moves: this.moves, peerId: from },
          { epoch: this.epoch, seat: this.hostSeat, moves: this.moves, peerId: this.transport.selfId },
        );
        if (beat > 0) {
          this.detach();
          this.onDemoted?.(from, otherEpoch);
          return;
        }
      }
      // Se un ospite isolato manda claimHost mentre siamo vivi alla stessa epoca, gli ricordiamo che ci siamo.
      if (msg.t === 'claimHost' && this.started) {
        this.transport.send({ t: 'hostAlive', epoch: this.epoch }, from);
        if (otherEpoch <= this.epoch) this.publishPresence(from);
      }
      return;
    }
    // un dispositivo che manda troppi messaggi: quelli in più si scartano. Mosse e conferme no:
    // le mosse fuori turno si rifiutano subito e le conferme seguono gli stati mandati dall'oste.
    if (msg.t !== 'action' && msg.t !== 'ack' && !this.flood.allow(from, this.now())) {
      this.dropped++;
      return;
    }
    if (msg.t === 'hello') {
      const content = typeof msg.content === 'number' ? msg.content : undefined;
      if (versionCheck({ v: PROTOCOL_VERSION, content: CONTENT_VERSION }, { v: msg.v, content }) !== 'ok') {
        // chi ha il sito vecchio lo sa: "ricarica la pagina" a lui, "aggiorna" a chi ha creato il tavolo
        const verdict = compareVersions({ protocol: PROTOCOL_VERSION, content: CONTENT_VERSION }, { protocol: Number(msg.v), content: content ?? NaN });
        this.transport.send({ t: 'bye', ...why({ k: 'net.version' }), verdict }, from);
        return;
      }
      if (typeof msg.key === 'string' && msg.key) this.keyOfPeer.set(from, msg.key.slice(0, 40));
      const key = this.keyOfPeer.get(from);
      if (key !== undefined && this.banned.has(key)) {
        // prima un elenco vuoto (così l'ospite sa chi è l'oste e ascolta il saluto), poi il saluto
        this.transport.send({ t: 'lobby', members: [], computers: 0 }, from);
        this.transport.send({ t: 'bye', ...why({ k: 'net.removed' }) }, from);
        return;
      }
      if (!this.started) {
        const known = this.members.find((m) => m.id === from);
        if (!known) {
          if (this.members.length + this.computers >= MAX_SEATS) this.computers = Math.max(0, this.computers - 1);
          if (this.members.length >= MAX_SEATS) {
            this.transport.send({ t: 'bye', ...why({ k: 'net.full' }) }, from);
            return;
          }
          this.members.push({ id: from, name: cleanName(msg.name, `${t('online.guestName')} ${this.members.length}`), look: msg.look ? cleanLook(msg.look, this.members.length) : null, ready: false, host: false });
        }
        this.publishLobby();
        return;
      }
      const seat = this.seatFor(from, typeof msg.seat === 'number' ? msg.seat : undefined);
      if (seat === null) this.watchers.add(from);
      else {
        this.watchers.delete(from);
        if (this.state && this.epoch > 0 && msg.mySecret) applySeatSecret(this.state, seat, msg.mySecret as SeatSecret, this.placeholderGoals);
      }
      this.transport.send({ t: 'welcome', seat, ...this.boardInfo(), ...(this.epoch > 0 ? { epoch: this.epoch } : {}) }, from);
      this.sendState(from, null);
      if (seat !== null) {
        this.publishPresence();
        this.onChange?.(this.state, this.state!, null);
      } else this.publishPresence(from);
      return;
    }
    if (msg.t === 'ready') {
      const m = this.members.find((x) => x.id === from);
      if (!m || this.started) return;
      const i = this.members.indexOf(m);
      m.ready = !!msg.ready;
      // nome e personaggio decisi da chi ha creato il tavolo restano quelli
      if (!m.byHost) Object.assign(m, { name: cleanName(msg.name, m.name), look: msg.look ? cleanLook(msg.look, i) : m.look });
      this.publishLobby();
      return;
    }
    if (msg.t === 'say') {
      const seat = this.seats.get(from);
      if (seat !== undefined && !this.say(seat, msg.id)) {
        const retryMs = this.sayRetry(seat);
        if (retryMs > 0) this.transport.send({ t: 'slowDown', retryMs }, from);
      }
      return;
    }
    if (msg.t === 'rematchReply') {
      const clean = cleanRematchReply(msg);
      const seat = this.seats.get(from);
      if (!clean || !this.rematch || seat === undefined || !this.rematch.pending.delete(seat)) return;
      if (clean.accept) this.rematch.accepted.add(seat);
      else this.rematch.declined.add(seat);
      if (this.rematch.pending.size === 0) this.launchRematch();
      else this.publishRematch();
      return;
    }
    if (msg.t === 'ack') {
      if (msg.host === this.transport.selfId) this.seqs.ack(from, msg.seq);
      return;
    }
    if (msg.t === 'resend') {
      if (msg.host === this.transport.selfId && this.state) this.sendState(from, null);
      return;
    }
    if (msg.t === 'action') {
      // la stessa mossa arrivata due volte (rete che ripete, ospite che riprova): non si rifà,
      // si rimanda lo stato così l'ospite sa com'è andata
      if (this.seqs.isDuplicate(from, msg.seq)) {
        if (this.state) this.sendState(from, null);
        return;
      }
      this.seqs.markAction(from, msg.seq);
      const seat = this.seats.get(from);
      const result: Message | null = seat === undefined ? { k: 'net.watching' } : isSeatAction(msg.action) ? { k: 'net.notYourTurn' } : this.tryApply(seat, msg.action, true);
      if (result) this.transport.send({ t: 'rejected', seq: msg.seq, ...why(result) }, from);
    }
  }

  // Posto per chi entra a partita iniziata: il suo (stessa chiave o posto richiesto dopo un cambio d'oste),
  // altrimenti uno rimasto senza nessuno, altrimenti si guarda soltanto.
  private seatFor(peer: string, preferredSeat?: number): number | null {
    const known = this.seats.get(peer);
    if (known !== undefined) return known;
    const offline = this.offlineSeats();
    const key = this.keyOfPeer.get(peer);
    const mine = key !== undefined ? this.seatOfKey.get(key) : undefined;
    let seat: number | null = null;
    if (mine !== undefined && offline.includes(mine)) seat = mine;
    else if (preferredSeat !== undefined && Number.isInteger(preferredSeat) && offline.includes(preferredSeat)) seat = preferredSeat;
    else {
      // prima i posti di cui nessuno conosce la chiave, poi gli altri senza nessuno
      const claimed = new Set(this.seatOfKey.values());
      seat = offline.find((s) => !claimed.has(s)) ?? offline[0] ?? null;
    }
    if (seat === null) return null;
    this.seats.set(peer, seat);
    // chi rientra proprio nel suo turno ha tutto il tempo per la mossa
    if (actingPlayer(this.state!) === seat) this.lastMoveAt = this.now();
    if (key !== undefined) {
      for (const [k, s] of this.seatOfKey) if (s === seat) this.seatOfKey.delete(k);
      this.seatOfKey.set(key, seat);
    }
    return seat;
  }

  setTurnLimit(ms: number | null): void {
    this.limitMs = ms && ms > 0 ? ms : null;
    this.lastMoveAt = this.now();
    this.publishPresence();
  }

  // Avvia la partita con chi è al tavolo (nell'ordine di arrivo) e i posti del computer.
  start(rules: Partial<GameRules>, seed: number): GameState {
    const players: PlayerSetup[] = this.members.map((m, i) => ({ name: m.name, appearance: m.look ?? cleanLook(null, i) }));
    for (let c = 0; c < this.computers; c++) {
      const seat = players.length;
      players.push({ name: `Computer ${c + 1}`, isBot: true, appearance: cleanLook(null, seat), bot: { level: 'normale', style: BOT_STYLES[c % BOT_STYLES.length].id } });
    }
    // due giocatori con lo stesso colore: il secondo prende il primo colore libero
    const looks = uniqueColors(players.map((p) => p.appearance!));
    players.forEach((p, i) => (p.appearance = looks[i]));
    const seats = new Map<string, number>();
    this.members.forEach((m, i) => {
      if (!m.host) seats.set(m.id, i);
    });
    const state = openRound(createGame(players, this.ctx, rules, seed), this.ctx);
    this.startWith(state, seats);
    return state;
  }

  // Avvia la partita preparata su questo schermo: "seats" dice quale telefono gioca quale posto.
  // I telefoni rimasti senza posto guardano soltanto.
  startLocal(state: GameState, seats: Map<string, number>): void {
    this.phoneSeats = new Set(seats.values());
    this.hostSeat = this.firstLocalSeat(state);
    for (const m of this.members) {
      if (m.host || seats.has(m.id)) continue;
      this.watchers.add(m.id);
      this.transport.send({ t: 'welcome', seat: null, ...this.boardInfo() }, m.id);
    }
    this.startWith(state, seats);
  }

  private firstLocalSeat(state: GameState): number {
    return state.players.find((p) => !p.isBot && !this.phoneSeats?.has(p.id))?.id ?? 0;
  }

  // Sullo stesso schermo: il posto che sta usando lo schermo adesso (quello di turno, se lo gioca
  // lo schermo). Online è sempre il posto di chi ha creato il tavolo.
  screenSeat(): number {
    if (!this.state || !this.phoneSeats) return this.hostSeat;
    const seat = actingPlayer(this.state);
    const p = this.state.players[seat];
    return p && !p.isBot && ![...this.seats.values()].includes(seat) ? seat : this.hostSeat;
  }

  // Avvia con uno stato già pronto (per i test o per riprendere una partita).
  startWith(state: GameState, seats: Map<string, number>): void {
    this.state = state;
    this.seats = new Map(seats);
    for (const [peer, seat] of this.seats) {
      const key = this.keyOfPeer.get(peer);
      if (key !== undefined) this.seatOfKey.set(key, seat);
    }
    this.lastMoveAt = this.now();
    for (const [peer, seat] of this.seats) this.transport.send({ t: 'welcome', seat, ...this.boardInfo(), ...(this.epoch > 0 ? { epoch: this.epoch } : {}) }, peer);
    this.broadcastState(null);
    this.publishPresence();
    this.onChange?.(null, state, null);
  }

  // Ciclo 5 (B1): questo dispositivo era ospite e prende la guida del tavolo con una nuova epoca.
  takeover(opts: { state: GameState; moves: number; hostSeat: number; epoch: number; limitMs: number | null; boardId?: string; seed: number }): void {
    this.epoch = Math.max(1, opts.epoch);
    this.moves = opts.moves + 1;
    this.hostSeat = opts.hostSeat;
    this.limitMs = opts.limitMs;
    this.phoneSeats = null;
    if (typeof opts.boardId === 'string' && opts.boardId) this.boardId = opts.boardId;
    const { state, placeholderGoals } = rebuildHostState(opts.state, this.ctx, opts.hostSeat, opts.seed);
    this.placeholderGoals = placeholderGoals;
    this.startWith(state, new Map());
  }

  // Riprende il tavolo dopo che la pagina dell'oste si è ricaricata: gli ospiti, ritrovato l'oste,
  // si ripresentano con la loro chiave e riprendono il posto. Intanto gioca il computer.
  restore(snap: HostSnapshot): void {
    this.moves = snap.moves;
    this.seatOfKey = new Map(snap.keys);
    this.limitMs = snap.limitMs;
    this.phoneSeats = Array.isArray(snap.phoneSeats) ? new Set(snap.phoneSeats.filter((s) => Number.isInteger(s))) : null;
    this.hostSeat = typeof snap.hostSeat === 'number' && Number.isInteger(snap.hostSeat) ? snap.hostSeat : 0;
    this.epoch = typeof snap.epoch === 'number' && snap.epoch >= 0 ? snap.epoch : 0;
    if (typeof snap.boardId === 'string' && snap.boardId) this.boardId = snap.boardId;
    this.startWith(snap.state, new Map());
  }

  snapshot(): HostSnapshot | null {
    if (!this.state) return null;
    return { state: this.state, moves: this.moves, keys: [...this.seatOfKey], limitMs: this.limitMs, hostSeat: this.hostSeat, boardId: this.boardId, ...(this.epoch > 0 ? { epoch: this.epoch } : {}), ...(this.phoneSeats ? { phoneSeats: [...this.phoneSeats] } : {}) };
  }

  // Mossa della persona che usa lo schermo dell'oste.
  act(action: Action): Message | null {
    if (!this.state) return { k: 'net.notStarted' };
    return this.tryApply(this.screenSeat(), action, true);
  }

  // Mossa di chi tiene la partita (nome, personaggio, persona o computer, togliere un giocatore):
  // solo da questo schermo, in qualunque momento. Chi giocava quel posto da un altro dispositivo,
  // se il posto passa al computer o esce dalla partita, da lì in poi guarda soltanto.
  admin(action: SeatAction): Message | null {
    const prev = this.state;
    if (!prev) return { k: 'net.notStarted' };
    if (prev.phase === 'gameOver') return { k: 'err.gameOver' };
    const seat = action.playerId;
    // online il posto di chi ha creato il tavolo resta suo
    const leaves = action.type === 'removePlayer' || action.isBot === true;
    if (!this.phoneSeats && seat === this.hostSeat && leaves) return { k: 'err.notNow' };
    let next: GameState;
    try {
      next = applyAction(prev, action, this.ctx);
    } catch (e) {
      return e instanceof RuleError ? { k: e.key, p: e.params } : { k: 'net.badMove' };
    }
    this.state = next;
    this.moves++;
    this.lastMoveAt = this.now();
    this.away.delete(seat);
    if (leaves) {
      for (const [peer, s] of [...this.seats]) {
        if (s !== seat) continue;
        this.seats.delete(peer);
        this.watchers.add(peer);
        this.transport.send({ t: 'welcome', seat: null, ...this.boardInfo() }, peer);
      }
      for (const [k, s] of [...this.seatOfKey]) if (s === seat) this.seatOfKey.delete(k);
      this.phoneSeats?.delete(seat);
    }
    if (this.phoneSeats) this.hostSeat = this.firstLocalSeat(next);
    this.broadcastState(action);
    this.publishPresence();
    this.onChange?.(prev, next, action);
    return null;
  }

  // Applica la mossa se tocca a quel posto. Restituisce il motivo del rifiuto, o null.
  // "byPerson": la mossa l'ha fatta la persona del posto, che così torna a giocare da sé.
  private tryApply(seat: number, action: Action, byPerson: boolean): Message | null {
    const prev = this.state;
    if (!prev) return { k: 'net.notStarted' };
    if (prev.phase === 'gameOver') return { k: 'err.gameOver' };
    if (actingPlayer(prev) !== seat) return { k: 'net.notYourTurn' };
    let next: GameState;
    try {
      next = applyAction(prev, action, this.ctx);
    } catch (e) {
      // anche una mossa malformata arrivata dalla rete finisce qui, senza fermare la partita
      return e instanceof RuleError ? { k: e.key, p: e.params } : { k: 'net.badMove' };
    }
    this.state = next;
    this.moves++;
    this.lastMoveAt = this.now();
    const back = byPerson && this.away.delete(seat);
    this.broadcastState(action);
    if (back) this.publishPresence();
    this.onChange?.(prev, next, action);
    return null;
  }

  // Posti che muove l'oste per conto del computer: i computer, i posti rimasti senza persona
  // e chi ha lasciato scadere il tempo.
  isComputerSeat(seat: number): boolean {
    if (!this.state) return false;
    if (this.away.has(seat)) return true;
    // sullo stesso schermo il computer gioca solo i posti dei computer
    if (this.phoneSeats) return !!this.state.players[seat]?.isBot;
    if (seat === this.hostSeat) return false;
    if (this.state.players[seat].isBot) return true;
    return ![...this.seats.values()].includes(seat);
  }

  // Fa una mossa del computer se tocca a lui. Vero se ha mosso.
  stepComputer(): boolean {
    if (!this.state || this.state.phase === 'gameOver') return false;
    const seat = actingPlayer(this.state);
    if (!this.isComputerSeat(seat)) return false;
    return this.tryApply(seat, chooseBotAction(this.state, this.ctx), false) === null;
  }

  // Millisecondi rimasti alla persona di turno (null: nessun limite o tocca al computer).
  timeLeft(): number | null {
    if (!this.state || this.limitMs === null || this.state.phase === 'gameOver') return null;
    if (this.isComputerSeat(actingPlayer(this.state))) return null;
    return Math.max(0, this.lastMoveAt + this.limitMs - this.now());
  }

  // Tempo scaduto: da qui in poi per quel posto gioca il computer, finché la persona non fa una mossa.
  // A fine partita controlla anche i 30 secondi della proposta di rivincita.
  checkTimer(): boolean {
    this.resendStale();
    if (this.rematch && this.rematchTimeLeft() === 0) {
      this.launchRematch();
      return true;
    }
    if (this.timeLeft() !== 0) return false;
    this.away.add(actingPlayer(this.state!));
    this.publishPresence();
    this.onChange?.(this.state, this.state!, null);
    return true;
  }

  // Millisecondi rimasti agli ospiti per rispondere alla proposta di rivincita.
  rematchTimeLeft(): number | null {
    if (!this.rematch) return null;
    return Math.max(0, this.rematch.startedAt + REMATCH_TIMEOUT_MS - this.now());
  }

  // A fine partita l'oste propone la rivincita agli ospiti collegati.
  proposeRematch(seed = Math.floor(Math.random() * 2 ** 32)): boolean {
    if (!this.state || this.state.phase !== 'gameOver' || this.rematch) return false;
    const guests = [...new Set(this.seats.values())].filter((s) => s !== this.hostSeat && !this.state!.players[s]?.isBot);
    this.rematch = {
      accepted: new Set([this.hostSeat]),
      declined: new Set(),
      pending: new Set(guests),
      startedAt: this.now(),
      seed,
    };
    if (this.rematch.pending.size === 0) this.launchRematch();
    else this.publishRematch();
    return true;
  }

  private publishRematch(): void {
    if (!this.rematch) return;
    this.transport.send({
      t: 'rematch',
      accepted: [...this.rematch.accepted],
      declined: [...this.rematch.declined],
      pending: [...this.rematch.pending],
      timeoutMs: REMATCH_TIMEOUT_MS,
    });
    this.onRematch?.();
  }

  private launchRematch(): void {
    const finalState = this.state;
    const r = this.rematch;
    if (!finalState || !r) return;
    this.rematch = null;
    const oldHostSeat = this.hostSeat;
    const oldPeers = new Map<number, string>();
    for (const [peer, seat] of this.seats) oldPeers.set(seat, peer);
    const setup = rematchSetup(finalState, { rules: finalState.rules, boardId: this.boardId }, this.ctx, () => r.seed);
    const newSeats = new Map<string, number>();
    let nextHostSeat = 0;
    const players: PlayerSetup[] = setup.players.map((pl, newSeat) => {
      const oldSeat = setup.seatOrder[newSeat];
      // sullo stesso schermo restano a giocare tutte le persone senza telefono
      const local = this.phoneSeats && !this.phoneSeats.has(oldSeat) && !finalState.players[oldSeat]?.isBot;
      if (oldSeat === oldHostSeat || local) {
        nextHostSeat = newSeat;
        return { ...pl, isBot: false };
      }
      const peer = oldPeers.get(oldSeat);
      if (r.accepted.has(oldSeat) && peer !== undefined) {
        newSeats.set(peer, newSeat);
        return { ...pl, isBot: false };
      }
      // chi ha rifiutato, non ha risposto in tempo o era già un computer passa al computer
      return {
        ...pl,
        isBot: true,
        bot: pl.bot ?? { level: 'normale', style: BOT_STYLES[newSeat % BOT_STYLES.length].id },
      };
    });
    // chi non ha accettato non ha più un posto in questa partita: guarda soltanto
    for (const [peer] of this.seats) {
      if (!newSeats.has(peer)) {
        this.transport.send({ t: 'welcome', seat: null }, peer);
        this.watchers.add(peer);
      }
    }
    this.seatOfKey.clear();
    this.away.clear();
    this.hostSeat = nextHostSeat;
    this.moves++;
    const next = openRound(createGame(players, this.ctx, setup.rules, setup.seed), this.ctx);
    if (this.phoneSeats) {
      this.phoneSeats = new Set(newSeats.values());
      this.hostSeat = this.firstLocalSeat(next);
    }
    this.startWith(next, newSeats);
  }

  // Reazione o frase pronta di un posto: si manda a tutti (anche a chi l'ha scritta). Falso se scartata.
  say(seat: number, id: unknown): boolean {
    if (!this.state || typeof id !== 'string' || !sayText(id)) return false;
    const t = this.now();
    if (t - (this.lastSay.get(seat) ?? -Infinity) < SAY_GAP_MS) return false;
    if (!this.sayLimit.allow(seat, t)) return false;
    this.lastSay.set(seat, t);
    this.transport.send({ t: 'said', seat, id });
    this.onSaid?.(seat, id);
    return true;
  }

  // Fra quanti ms il posto può mandare un'altra reazione (0 = subito).
  sayRetry(seat: number): number {
    const t = this.now();
    return Math.max(0, (this.lastSay.get(seat) ?? -Infinity) + SAY_GAP_MS - t, this.sayLimit.retryIn(seat, t));
  }

  close(): void {
    this.transport.send({ t: 'bye', ...why({ k: 'net.closed' }) });
    this.transport.leave();
  }
}
