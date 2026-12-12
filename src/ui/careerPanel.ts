import { BOARDS } from '../data';
import { boardTitle,t,type MsgKey } from '../i18n';
import { careerSummary,type Career } from '../progression/career';
import { weeklyView, weekId, WEEKLY_MISSIONS } from '../progression/weekly';
import { COSMETICS } from '../progression/cosmetics';
import { escapeHtml } from './view';

export const cosmeticName=(id:string)=>t(('cosmetic.'+id) as MsgKey);

export function careerPanel(career?:Career){
  const c=careerSummary(career);
  const now=new Date();
  const missions=weeklyView(career?.weekly,weekId(now,-now.getTimezoneOffset()));
  return `<section class="career">
    <strong>${t('career.level')} ${c.level} · ${c.xp} XP</strong>
    <progress aria-label="XP" max="${c.span||1}" value="${c.span ? c.into : 1}"></progress>
    <h4>${t('career.week')}</h4>
    ${missions.map(m=>`<div>${m.done?'✓ ':''}${t(('career.m'+WEEKLY_MISSIONS.findIndex(x=>x.id===m.id)) as MsgKey)} · ${m.value}/${m.target} · ${m.xp} XP</div>`).join('')}
    <h4>${t('career.stats')}</h4>
    ${BOARDS.map(b=>{
      const s=c.maps[b.id];
      return `<div>${c.rewards.includes('distintivo-mappa-'+b.id)?'★ ':''}${escapeHtml(boardTitle(b.id,b.data))} · ${s?.wins??0}/${s?.games??0} · Ƒ ${s?.bestWorth??0}</div>`;
    }).join('')}
    <details><summary>${t('career.rewards')} · ${c.rewards.length}</summary>
    ${COSMETICS.map(x=>`<div>${c.rewards.includes(x.id)?'✓':'○'} ${cosmeticName(x.id)} ${x.rule.by==='level'? ' · '+t('career.level')+' '+x.rule.level:''}</div>`).join('')}</details>
  </section>`;
}
