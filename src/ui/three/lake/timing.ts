// La scadenza segue il timestamp del display. Non accodare frame da recuperare.
export class FrameGate {
  private due=0;
  private cap=0;
  reset(){this.due=0;}
  accept(now:number,limit=60){
    if(limit!==this.cap){this.cap=limit;this.reset();}
    if(!limit)return true;
    const step=1000/limit;
    if(now+1<this.due)return false;
    // A 30 Hz un refresh perso su un display a 60 Hz non deve
    // produrre una coppia di intervalli 50/16 ms.
    const rebase=limit===30 ? step*.45 : step;
    this.due=this.due===0||now-this.due>=rebase?now+step:this.due+step;
    return true;
  }
}

export type Power={thermal:string|null,speed:number|null,scheduler:number|null};
export function powerSample([state,speed,scheduler]:number[]):Power{
  const valid=(n:number)=>Number.isFinite(n)&&n>=0&&n<=100?n:null;
  return {thermal:['nominal','fair','serious','critical'][state]??null,speed:valid(speed),scheduler:valid(scheduler)};
}

export async function readPower(){
  const api=(window as Window & {__TAURI__?:{core?:{invoke:(cmd:string)=>Promise<number[]>}}}).__TAURI__?.core;
  if(!api)return null;
  try{return powerSample(await api.invoke('lake_power'));}catch{return null;}
}
