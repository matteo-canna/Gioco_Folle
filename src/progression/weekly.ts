// Missioni settimanali: tre a settimana, scelte in modo deterministico dalla settimana stessa
// (stessa settimana = stesse missioni su ogni dispositivo, anche senza rete).
// La settimana è quella ISO (da lunedì a domenica) nell'ora locale: chi chiama passa la data e lo
// scarto dell'ora locale in minuti, così i test scelgono l'orologio che vogliono.
// Tutte le missioni si possono fare con le regole standard.

export interface WeeklyMission {
  id: string;
  // quanto serve per completarla
  target: number;
  // punti esperienza al completamento
  xp: number;
}

// Cosa ha fatto una persona in una partita finita: è l'unico ingresso delle missioni.
export interface MissionGameInput {
  won: boolean;
  // quartieri completi a fine partita
  groups: number;
  rentReceived: number;
  built: number;
  trades: number;
  bought: number;
  doubles: number;
  worth: number;
}

// Catalogo delle missioni. Le soglie sono pensate per 1-3 partite normali a settimana.
//  partite-2: concludere 2 partite        vittoria-1: vincere 1 partita
//  quartiere-1: completare 1 quartiere    affitti-1500: incassare 1500 di affitti
//  case-10: costruire 10 case             scambi-2: concludere 2 scambi
//  acquisti-8: comprare 8 proprietà       doppi-5: fare 5 doppi
//  patrimonio-3000: finire una partita con almeno 3000 di patrimonio
export const WEEKLY_MISSIONS: readonly WeeklyMission[] = [
  { id: 'partite-2', target: 2, xp: 100 },
  { id: 'vittoria-1', target: 1, xp: 150 },
  { id: 'quartiere-1', target: 1, xp: 100 },
  { id: 'affitti-1500', target: 1500, xp: 120 },
  { id: 'case-10', target: 10, xp: 120 },
  { id: 'scambi-2', target: 2, xp: 100 },
  { id: 'acquisti-8', target: 8, xp: 100 },
  { id: 'doppi-5', target: 5, xp: 80 },
  { id: 'patrimonio-3000', target: 1, xp: 120 },
];

export const MISSIONS_PER_WEEK = 3;

// Quanto avanza ogni missione con una partita.
export function missionGain(id: string, g: MissionGameInput): number {
  switch (id) {
    case 'partite-2':
      return 1;
    case 'vittoria-1':
      return g.won ? 1 : 0;
    case 'quartiere-1':
      return g.groups;
    case 'affitti-1500':
      return g.rentReceived;
    case 'case-10':
      return g.built;
    case 'scambi-2':
      return g.trades;
    case 'acquisti-8':
      return g.bought;
    case 'doppi-5':
      return g.doubles;
    case 'patrimonio-3000':
      return g.worth >= 3000 ? 1 : 0;
    default:
      return 0;
  }
}

// Settimana ISO come "2026-W50". "offsetMinutes" è lo scarto dell'ora locale da UTC
// (in Italia +60 d'inverno, +120 d'estate; nel browser: -new Date().getTimezoneOffset()).
export function weekId(now: Date, offsetMinutes = 0): string {
  const local = new Date(now.getTime() + offsetMinutes * 60_000);
  // giovedì della stessa settimana: il suo anno è l'anno della settimana ISO
  const day = (local.getUTCDay() + 6) % 7; // lunedì = 0
  const thursday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - day + 3);
  const year = new Date(thursday).getUTCFullYear();
  const firstThursday = Date.UTC(year, 0, 4);
  const firstDay = (new Date(firstThursday).getUTCDay() + 6) % 7;
  const week1Thursday = firstThursday - firstDay * 86_400_000 + 3 * 86_400_000;
  const week = 1 + Math.round((thursday - week1Thursday) / (7 * 86_400_000));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

// Confronta due settimane: negativo se "a" viene prima.
export function compareWeeks(a: string, b: string): number {
  return a.localeCompare(b);
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Le tre missioni della settimana, sempre le stesse per la stessa settimana.
export function missionsForWeek(week: string): WeeklyMission[] {
  const pool = [...WEEKLY_MISSIONS];
  const out: WeeklyMission[] = [];
  let h = hash(`gioco-folle-${week}`);
  while (out.length < MISSIONS_PER_WEEK && pool.length) {
    out.push(pool.splice(h % pool.length, 1)[0]);
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  }
  return out;
}

// Stato delle missioni della settimana in corso (salvato nel profilo).
export interface WeeklyState {
  week: string;
  // avanzamento per missione
  progress: Record<string, number>;
  // missioni già completate questa settimana (i loro XP sono già stati dati)
  done: string[];
}

export function emptyWeekly(week: string): WeeklyState {
  return { week, progress: {}, done: [] };
}

// Porta lo stato alla settimana di "week": se è cambiata si riparte da zero.
// Una settimana più vecchia di quella salvata (orologio indietro) non cancella niente.
export function rollWeek(state: WeeklyState | undefined, week: string): WeeklyState {
  if (!state || compareWeeks(state.week, week) < 0) return emptyWeekly(week);
  return state;
}

// Avanzamento leggibile dall'interfaccia: missione, valore (al massimo il traguardo) e completata.
export interface MissionView extends WeeklyMission {
  value: number;
  done: boolean;
}

export function weeklyView(state: WeeklyState | undefined, week: string): MissionView[] {
  const s = rollWeek(state, week);
  const current = s.week === week ? s : emptyWeekly(week);
  return missionsForWeek(week).map((m) => ({ ...m, value: Math.min(m.target, current.progress[m.id] ?? 0), done: current.done.includes(m.id) }));
}

// Aggiunge una partita alle missioni della settimana. Restituisce il nuovo stato e le missioni
// completate adesso (con i loro XP). Se la partita è di una settimana più vecchia di quella
// salvata non conta per le missioni.
export function applyGameToWeek(state: WeeklyState | undefined, week: string, g: MissionGameInput): { state: WeeklyState; completed: WeeklyMission[] } {
  const s = rollWeek(state, week);
  if (s.week !== week) return { state: s, completed: [] };
  const next: WeeklyState = { week, progress: { ...s.progress }, done: [...s.done] };
  const completed: WeeklyMission[] = [];
  for (const m of missionsForWeek(week)) {
    next.progress[m.id] = Math.min(m.target, (next.progress[m.id] ?? 0) + missionGain(m.id, g));
    if (next.progress[m.id] >= m.target && !next.done.includes(m.id)) {
      next.done.push(m.id);
      completed.push(m);
    }
  }
  return { state: next, completed };
}

// Unisce due stati (importazione di un profilo): vince la settimana più recente; nella stessa
// settimana si tiene il massimo di ogni avanzamento, così reimportare non raddoppia.
export function mergeWeekly(a: WeeklyState | undefined, b: WeeklyState | undefined): WeeklyState | undefined {
  if (!a) return b;
  if (!b) return a;
  const c = compareWeeks(a.week, b.week);
  if (c !== 0) return c > 0 ? a : b;
  const progress: Record<string, number> = { ...a.progress };
  for (const [k, v] of Object.entries(b.progress)) progress[k] = Math.max(progress[k] ?? 0, v);
  return { week: a.week, progress, done: [...new Set([...a.done, ...b.done])] };
}
