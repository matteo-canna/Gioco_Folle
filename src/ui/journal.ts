import { SPEC_NODES } from '../progression/specializations';
import { seal } from './mapTools';
import { CITY_IDS, SPEC_PATHS, type StageView, type StageGoal, type StageDef, type CampaignProgress, type SpecNodeView, type ChallengeAttempt, type ChoiceComparison, type Forecast, type TradeAlternative } from '../contracts/cycle2';
import { boardTitle,t } from '../i18n';
import { boardThumb } from './boardArt';
import { projectLabel } from './projectArt';
import { botLabel, escapeHtml as esc, money } from './view';

export function objective(g:StageGoal){
  const n='min' in g?g.min:'count' in g?g.count:'stage' in g?g.stage:undefined;
  const label=g.kind==='project'?projectLabel(g.projectId):t(`goal2.${g.kind}`);
  const when='when' in g?' · '+t(`goal2.${g.when}`):'';
  return label+(n===undefined?'':' ≥ '+n)+when;
}

function routeMap(stages:StageDef[],views:StageView[],current?:string) {
  const points=stages.map(d=>{
    const fork=stages.filter(s=>s.order===d.order);
    const y=fork.length>1 ? (d===fork[0]?17:69) : d.order%2?43:32;
    const state=views.find(v=>v.id===d.id)?.state;
    return {d,x:19+(d.order-1)*60,y,state};
  });
  const links=points.flatMap(({d,x,y,state})=>d.next.map(id=>{
    const end=points.find(p=>p.d.id===id);
    return end?`<path d="M${x} ${y} C${x+32} ${y},${end.x-32} ${end.y},${end.x} ${end.y}" stroke="${state==='completed'?'#ffcf74':'#c6d9d4'}" stroke-width="3" stroke-dasharray="${state==='completed'?'none':'4 4'}" fill="none"/>`:'';
  }));
  return `<svg class="stage-route" viewBox="0 0 278 86" aria-hidden="true">${links.join('')}
    ${points.map(({d,x,y,state})=>`<g transform="translate(${x} ${y})">
      <circle r="13" fill="${state==='completed'?'#ffcf74':'#10312b'}" stroke="${state==='locked'?'#91a7a7':'#ffcf74'}" stroke-width="${current===d.id?5:2}"/>
      <text y="4" text-anchor="middle" fill="${state==='completed'?'#10312b':'#fff4d8'}" font-size="12" font-weight="700">${d.order}${d.branch?esc(d.id.slice(-1).toUpperCase()):''}</text></g>`).join('')}</svg>`;
}

export function journal(defs:readonly StageDef[],views:StageView[],progress:CampaignProgress){
  return `<section class="travel"><h2>${t('book.title')}</h2><div class="city-pages">${CITY_IDS.map((id,i)=>{
    const stages=defs.filter(d=>d.chapter===id);
    const completed=stages.filter(d=>views.find(v=>v.id===d.id)?.state==='completed').length;
    return `<article><header style="background-image:linear-gradient(transparent,#071f2bea),url(${boardThumb(id)})">
      <small>0${i+1} · ${completed}/${stages.length}</small><h3>${esc(boardTitle(id))}</h3>${routeMap(stages,views,progress.current?.stageId)}</header>
      ${stages.map(d=>{
        const v=views.find(x=>x.id===d.id);
        if(!v)return '';
        const current=progress.current?.stageId===d.id;
        const resume=current && !!progress.current?.save;
        return `<details class="journey-stage ${v.state}" ${current?'open':''}>
          <summary><b>${d.order}${d.branch?esc(d.id.slice(-1).toUpperCase()):''}</b> ${t(('chapter.'+d.id) as import('../i18n').MsgKey)}
            <span class="medal ${v.medal}">${v.medal==='none'?v.state==='locked'?'○':'→':'★ '+t(`book.${v.medal}`)}</span></summary>
          <div><small>${t(`lesson.${d.lesson}`)} · ${t('round.n',{n:d.maxRounds})}</small>
          <strong>${objective(d.main)}</strong>
          <small>${d.opponents.map(b=>esc(botLabel(b))).join(' · ')}</small>
          ${d.optional.map((g,j)=>`<span>${v.optional[j]?'✓':'◇'} ${objective(g)}</span>`).join('')}
          ${v.state==='locked'?`<small>${t('book.requires')} · ${v.requires.map(id=>{const r=defs.find(x=>x.id===id);return r?esc(boardTitle(r.chapter))+' '+r.order+(r.branch?esc(r.id.slice(-1).toUpperCase()):''):esc(id);}).join(' / ')}</small>`:`<button type="button" class="primary" data-stage="${esc(d.id)}">${t(resume?'setup.continue':'scenarios.play')}</button>`}
          </div></details>`;
      }).join('')}</article>`;
  }).join('')}</div></section>`;
}

export function outlook(f: Forecast) {
  // La stessa scala per entrambi gli orizzonti, inclusi lo zero e il saldo attuale.
  const lo = Math.min(0, f.cash, ...f.bands.map(b => b.p10));
  const hi = Math.max(0, f.cash, ...f.bands.map(b => b.p90));
  const x = (n: number) => 4 + 192 * (n - lo) / Math.max(1, hi - lo);
  return `<div class="outlook">
    <strong>${t('ledger.estimate')}</strong>
    ${f.bands.map(b => `<div><strong>${t('round.n',{n:b.rounds})} · ≈ ${money(b.p50)}</strong>
      <svg viewBox="0 0 200 24" aria-hidden="true">
        <path d="M4 12H196" stroke="var(--line-strong)" stroke-width="2"/>
        <path d="M${x(b.p10)} 12H${x(b.p90)}" stroke="var(--accent)" stroke-width="9" stroke-linecap="round"/>
        <path d="M${x(0)} 2V22" stroke="var(--danger)" stroke-width="2"/>
        <circle cx="${x(b.p50)}" cy="12" r="4" fill="var(--gold-bright)" stroke="var(--bg)"/>
      </svg>
      <span>P10–P90 · ${money(b.p10)} – ${money(b.p90)}</span>
      <span>${t('book.risk')} · ${Math.round(100*b.deficit)}%</span></div>`).join('')}
    ${f.certain.length ? `<b>${t('book.due')}</b>` : ''}
    ${f.certain.map(x => `<span>${t('round.n',{n:x.round})} · ${t(`book.${x.kind}`)} · ${money(x.amount)}</span>`).join('')}
    ${f.factors.length ? `<b>${t('ledger.factors')}</b>` : ''}
    ${f.factors.slice(0,4).map(x => `<span>${t(`ledger.${x.code}`)} · ${money(x.amount)}</span>`).join('')}
  </div>`;
}

export function alternatives(options:TradeAlternative[],names:string[],from:number){
  const fields=['cash','worth','redeemCost','expectedRent','groups','risk'] as const;
  return options.slice(0,3).map((a,i)=>`<details class="trade-delta"><summary>${t('studio.compare')} ${i+1} · ${esc(names[a.offer.to])}</summary>
    ${[a.from,a.to].map((side,j)=>`<b>${esc(names[j?a.offer.to:from])}</b>${fields.map(k=>`<div>${t(`metric.${k}`)} · ${side.before[k]} → ${side.after[k]}</div>`).join('')}`).join('')}
    <button type="button" data-action="useAlternative" data-option-trade="${i}">${t('book.use')}</button></details>`).join('');
}

export function specializationTree(nodes:SpecNodeView[], pick?:typeof SPEC_PATHS[number]|null){
  return `<div class="city-pages">${SPEC_PATHS.map(path=>`<article class="branch ${pick===path?'recommended':''}"><h3>${seal(path==='costruttore'?'house':path==='negoziatore'?'auction':'overview')} ${t(`book.${path}`)}${pick===path?`<small>${t('spec.pick')}</small>`:''}</h3>
    ${nodes.filter(n=>n.path===path).map(n=>{
      const metric=SPEC_NODES.find(d=>d.id===n.id)?.metric??'games';
      const title=t(('spec.'+metric) as import('../i18n').MsgKey);
      return `<div class="tier ${n.state}"><b>${n.state==='done'?'★':'◇'} ${n.tier} · ${title}</b>
      <progress max="${n.target}" value="${Math.min(n.target,n.value)}" aria-label="${title}"></progress>
      <small>${n.value}/${n.target}${n.requires.length?' · '+t('book.requires')+' '+t(`book.${path}`)+' '+(n.tier-1):''}</small></div>`;
    }).join('')}</article>`).join('')}</div>`;
}

export function archive(attempts:ChallengeAttempt[]){
  return [...attempts].reverse().map(a=>{
    const best=Math.max(...attempts.filter(x=>x.equivalence===a.equivalence).map(x=>x.score));
    return `<div class="tier">${esc(a.date)} · ${a.score} · ${t('book.record')} ${best} (${a.score-best})</div>`;
  }).join('');
}
export function simulation(c:ChoiceComparison,labels:string[]){
  return `<section class="simulation"><h3>${t('book.simulation')} · ${c.samples}</h3>${c.choices.map((x,i)=>`<div class="tier">
    <strong>${c.best===i?'★ ':''}${esc(labels[i])}</strong>
    <span>${t('career.worth')} ≈ ${money(Math.round(x.meanWorth))} · 90% [${Math.round(x.low)}, ${Math.round(x.high)}]</span>
    <span>${t('studio.victory')} ${Math.round(100*x.winRate)}% · ${t('studio.bankrupt')} ${Math.round(100*x.bankruptRate)}%</span></div>`).join('')}</section>`;
}
