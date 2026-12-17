import { board, cards, currentBoard } from '../data';
import { findCard, gameCards, type CardEffect } from '../engine';
import { cardText, deckName, t } from '../i18n';
import { toolIcon, type ToolIconName } from './mapTools';
import { boardArt } from './boardArt';

const symbol = {
  moveTo:'pin',moveBy:'back',moveToNearest:'rail',gain:'plus',pay:'tax',payEachPlayer:'trade',
  collectFromEachPlayer:'vault',goToJail:'lock',getOutOfJailFree:'flag',repairs:'house',choice:'collection',
} satisfies Record<CardEffect['kind'],ToolIconName>;

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

// La stessa matrice di stampa serve anche al replay e alle ricevute dei telefoni.
export function printCard(id: string, caption?:string): string {
  const card=findCard(gameCards({board,cards}),id);
  const label=escapeHtml(caption ?? cardText(id));
  if(!card)return label;
  const {deck,effect}=card;
  const city=board.cards?.some(c=>c.id===id);
  const art=boardArt(currentBoard());
  const copy='amount' in effect ? label.replace(String(effect.amount),'<b>'+effect.amount+'</b>') : label;
  return `<article class="ticket" data-deck="${deck}">
    <div class="ticket-back" aria-hidden="true" hidden>
      ${art?`<img alt="" src="${art}">`:''}<span>${escapeHtml(deckName(deck))}</span>
    </div>
    <div class="ticket-cover" aria-hidden="true">${art?`<img alt="" src="${art}">`:''}${toolIcon(symbol[effect.kind])}</div>
    <strong>${escapeHtml(deckName(deck))}</strong>
    ${city?`<small>${t('card.mapTag')}</small>`:''}
    <p>${copy}</p>
  </article>`;
}
