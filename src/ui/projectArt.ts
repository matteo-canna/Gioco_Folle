import { t,type MsgKey } from '../i18n';
import type { ProjectState } from '../contracts/cycle2';
import type { GameState } from '../engine';

// Posizioni sullo stesso reticolo 1024 × 1024 dei tre plastici.
export const sites:Record<string,[number,number,number]>={
  'lago-pontile':[330,856,0],'lago-mercato':[403,870,-.17],'lago-lungolago':[481,826,.36],
  'alpi-stazione':[636,300,-.7],'alpi-viadotto':[706,201,-.64],'alpi-rifugio':[781,146,.22],
  'venti-faro':[735,318,0],'venti-darsena':[137,660,1.35],'venti-terrazze':[650,291,.14],
};
export const projectLabel=(id:string)=>Object.hasOwn(sites,id)?t(('site.'+id) as MsgKey):'';
export function visibleProjects(s:GameState){
  const values=(s as GameState & {projects?:Record<string,ProjectState>}).projects;
  return Object.values(values??{}).filter(p=>Object.hasOwn(sites,p.id));
}
export function projectArt(s:GameState){
  return visibleProjects(s).map(p=>{
    const [x,y]=sites[p.id];
    const label=projectLabel(p.id);
    return `<span class="project-pin" style="left:${x/10.24}%;top:${y/10.24}%" title="${label} · ${p.stage}/3">
      <svg viewBox="0 0 42 46" role="img" aria-label="${label} · ${p.stage}/3">
      <path d="M2 3H40V34H27L21 43L15 34H2Z" fill="#133b40" stroke="#f8d699" stroke-width="2"/>
      <path d="M9 22V14L21 6L33 14V22H9" fill="#f3deb6"/><path d="M7 15L21 5L35 15" stroke="#c45630" stroke-width="4" fill="none"/>
      <path d="M18 22V15H24V22" fill="#603e36"/>
      ${[0,1,2].map(i=>`<circle cx="${12+9*i}" cy="28" r="3" fill="${p.stage>i?'#ffcd58':'#668483'}"/>`).join('')}</svg></span>`;
  }).join('');
}
