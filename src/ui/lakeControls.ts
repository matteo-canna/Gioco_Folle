import {t,type MsgKey} from '../i18n';
import {lakePrefs,limits,type LakeKey} from './lakePrefs';

export function lakeControls(keys:LakeKey[]){
 return keys.map(k=>{
   const range=limits[k],v=lakePrefs[k],label=t(`lake.${k}` as MsgKey),attr='data-lake="'+k+'"';
   if(range[1]===1)return `<label class="check"><input ${attr} type="checkbox" ${v?'checked':''}>${label}</label>`;
   if(range.length>2||k==='water'||k==='trees')return `<label>${label}<select ${attr}>${range.map(n=>`<option value="${n}" ${v===n?'selected':''}>${k==='fps'?n||'∞':n+'%'}</option>`).join('')}</select></label>`;
   return `<label class="range lake-slider">${label}<input ${attr} type="range" min="${range[0]}" max="${range[1]}" step="5" value="${v}"><output>${v}%</output></label>`;
 }).join('');
}
