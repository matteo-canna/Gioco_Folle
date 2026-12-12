// Scheda "Il tuo stile di gioco" nel profilo: che tipo di giocatore sei, le tue medie per partita
// e la mappa dove vai meglio. I calcoli stanno in src/progression/playStyle.ts.
import { BOARDS } from '../data';
import { boardTitle, getLang, t, type MsgKey } from '../i18n';
import { careerSummary, type Career } from '../progression/career';
import { playStyle, type StyleTotals } from '../progression/playStyle';
import { escapeHtml } from './view';

// La mappa con la percentuale di vittorie più alta (almeno 2 partite), a pari merito quella più giocata.
export function bestMap(career?: Career): { id: string; wins: number; games: number } | null {
  const maps = careerSummary(career).maps;
  let best: { id: string; wins: number; games: number } | null = null;
  for (const b of BOARDS) {
    const m = maps[b.id];
    if (!m || m.games < 2) continue;
    const rate = m.wins / m.games;
    const bestRate = best ? best.wins / best.games : -1;
    if (rate > bestRate || (rate === bestRate && best && m.games > best.games)) best = { id: b.id, wins: m.wins, games: m.games };
  }
  return best;
}

export function styleCard(totals: StyleTotals | undefined, career: Career | undefined, symbol: string): string {
  const ps = playStyle(totals);
  const head = `<h4>${t('style.title')}</h4>`;
  if (!ps.style) {
    return `<section class="play-style">${head}<p>${t(ps.games ? 'style.waitMore' : 'style.wait', { n: ps.missing })}</p></section>`;
  }
  const m = bestMap(career);
  const g = ps.perGame;
  // 7,3 in italiano e spagnolo, 7.3 in inglese
  const num = (n: number) => n.toLocaleString(getLang());
  return `<section class="play-style" data-style="${ps.style}">
    ${head}
    <p class="play-style-name"><strong>${t(`bot.style.${ps.style}` as MsgKey)}</strong> · ${t(`style.desc.${ps.style}` as MsgKey)}</p>
    <ul class="play-style-stats">
      <li>${t('style.bought', { n: num(g.bought) })}</li>
      <li>${t('style.built', { n: num(g.built) })}</li>
      <li>${t('style.trades', { n: num(g.trades) })}</li>
      <li>${t('style.rent', { in: `${symbol} ${g.rentReceived}`, out: `${symbol} ${g.rentPaid}` })}</li>
    </ul>
    ${m ? `<p>${t('style.bestMap', { board: escapeHtml(boardTitle(m.id)), wins: m.wins, games: m.games })}</p>` : ''}
    <p class="hint">${t('style.basis', { n: ps.games })}</p>
  </section>`;
}
