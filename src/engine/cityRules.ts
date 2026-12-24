// Regole della campagna (ciclo 2): progetti cittadini, catene di conseguenze e piani del computer.
// Importarlo le installa nel motore (vedi cityHooks.ts). Non va esportato da engine/index.ts:
// resta un pezzo caricato solo quando serve.
import bigJson from '../data/cards.big.json';
import { installBigCards } from './cards';
import { installCityRules } from './cityHooks';
import { RuleError } from './rules';
import { applyContribution, initProjects, projectRentFactor } from './projects';
import { applyChainChoice, emptyChains } from './chains';
import { cityLayerAfter } from './cityLayer';
import { planAction } from './botPlans';
import type { CardsData } from './types';

// Mazzo grande: 16 carte che servono solo con rules.bigDeck
installBigCards(bigJson as CardsData);

installCityRules({
  init(state, ctx) {
    if (state.rules.projects) state.projects = initProjects(ctx);
    if (state.rules.chains) state.chains = emptyChains();
  },
  apply(state, action, ctx) {
    if (action.type === 'contributeProject') {
      const err = applyContribution(state, ctx, action.projectId, action.amount);
      if (err) throw new RuleError(err);
    } else if (action.type === 'chooseChain') {
      const err = applyChainChoice(state, action.chainId, action.option);
      if (err) throw new RuleError(err);
    }
  },
  after: cityLayerAfter,
  rentFactor: projectRentFactor,
  plan: planAction,
});

export const CITY_RULES_READY = true;
