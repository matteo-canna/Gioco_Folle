// Aggancio delle regole della campagna (progetti cittadini e catene, ciclo 2) al motore.
// Il codice di quelle regole sta in un pezzo caricato a parte (cityRules.ts): chi gioca solo
// partite classiche non lo scarica. Prima di creare o riprendere una partita con rules.projects o
// rules.chains bisogna aspettare ensureCityRules() (le prove e gli script lo caricano subito).
import type { Action } from './rules';
import type { GameContext, GameRules, GameState } from './state';

export interface CityRules {
  // prepara lo stato di una partita nuova (progetti e catene vuoti)
  init(state: GameState, ctx: GameContext): void;
  // applica contributeProject e chooseChain; lancia RuleError se la mossa non va
  apply(state: GameState, action: Action, ctx: GameContext): void;
  // dopo ogni mossa: dividendi, catene offerte, scadute e risolte
  after(prev: GameState, next: GameState, action: Action, ctx: GameContext): void;
  // moltiplicatore degli affitti di un quartiere dato dai progetti (1 = nessuno)
  rentFactor(state: GameState, group: string | undefined): number;
  // mossa dei piani del computer (null = nessuna)
  plan(state: GameState, ctx: GameContext): Action | null;
}

let installed: CityRules | null = null;

export function installCityRules(rules: CityRules): void {
  installed = rules;
}

export function cityRules(): CityRules | null {
  return installed;
}

export function usesCityRules(rules: Partial<GameRules> | undefined): boolean {
  return !!(rules?.projects || rules?.chains);
}

// Il pezzo caricato a parte porta anche le carte del Mazzo grande: serve pure a chi accende solo quello.
export function needsCityCode(rules: Partial<GameRules> | undefined): boolean {
  return usesCityRules(rules) || !!rules?.bigDeck;
}

// Carica le regole della campagna e le carte del Mazzo grande (una volta sola; le volte dopo è immediato).
export function ensureCityRules(): Promise<void> {
  return installed ? Promise.resolve() : import('./cityRules').then(() => undefined);
}
