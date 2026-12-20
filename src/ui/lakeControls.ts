import {getLang} from '../i18n';
import {lakePrefs,limits,type LakeKey} from './lakePrefs';
const words={
 fps:['Limite FPS','FPS limit','Límite FPS'],scale:['Risoluzione 3D','3D resolution','Resolución 3D'],
 shadows:['Ombre','Shadows','Sombras'],water:['Riflessi','Reflections','Reflejos'],trees:['Vegetazione','Vegetation','Vegetación'],
 energy:['Risparmio energetico · 30 FPS','Power saving · 30 FPS','Ahorro · 30 FPS'],
 counter:['Mostra FPS','Show FPS','Mostrar FPS'],hud:['Dimensioni HUD','HUD size','Tamaño HUD'],
 immersive:['HUD a comparsa','Auto-hide HUD','Ocultar HUD'],camera:['Movimenti camera','Camera motion','Cámara'],
 motion:['Animazioni ambientali','Ambient animations','Animaciones ambientales'],
 tempo:['Velocità di gioco','Game speed','Velocidad'],ambient:['Ambiente','Ambience','Ambiente'],characters:['Passi delle pedine','Footsteps','Pasos']
};
export function lakeControls(keys:LakeKey[]){
 const i={it:0,en:1,es:2}[getLang()];
 return keys.map(k=>{
   const range=limits[k],v=lakePrefs[k],label=words[k][i],attr='data-lake="'+k+'"';
   if(range[1]===1)return `<label class="check"><input ${attr} type="checkbox" ${v?'checked':''}>${label}</label>`;
   if(range.length>2||k==='water'||k==='trees')return `<label>${label}<select ${attr}>${range.map(n=>`<option value="${n}" ${v===n?'selected':''}>${k==='fps'?n||'∞':n+'%'}</option>`).join('')}</select></label>`;
   return `<label class="range lake-slider">${label}<input ${attr} type="range" min="${range[0]}" max="${range[1]}" step="5" value="${v}"><output>${v}%</output></label>`;
 }).join('');
}
