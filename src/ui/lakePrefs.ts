const defaults={fps:import.meta.env.MODE==='desktop'?30:60,scale:100,shadows:100,water:100,trees:100,energy:0,counter:0,hud:100,immersive:0,camera:100,motion:100,tempo:100,ambient:100,characters:100};
export type LakeKey=keyof typeof defaults;
export const limits:Record<LakeKey,number[]>={
  fps:[0,30,45,60],scale:[50,100],shadows:[0,50,100],water:[50,100],trees:[50,100],
  energy:[0,1],counter:[0,1],hud:[80,115],immersive:[0,1],camera:[0,100],motion:[0,100],tempo:[50,150],ambient:[0,100],characters:[0,100]
};
export const lakePrefs={...defaults};
const key='sdrogopoli-lago-opzioni';
export function changeLake(k:LakeKey,v:number,save=true){
  const range=limits[k];
  if(!Number.isFinite(v)||v<range[0]||v>range[range.length-1]||(range.length>2&&!range.includes(v)))return;
  lakePrefs[k]=v;
  if(save)try{localStorage.setItem(key,JSON.stringify(lakePrefs));}catch{/* sessione privata */}
}
try{
  const data=JSON.parse(localStorage.getItem(key)??'{}');
  for(const k of Object.keys(defaults) as LakeKey[])changeLake(k,data[k],false);
}catch{/* preferenze non disponibili */}
