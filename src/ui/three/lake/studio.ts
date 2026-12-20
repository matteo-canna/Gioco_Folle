import * as T from 'three';
import {getLang} from '../../../i18n';
import type {Climate} from '../../expedition';

const labels={
  it:['Panorama','Strada','Ora','Meteo','Inclinazione','Altezza','Passo','Indietro','Avanti','Sereno','Pioggia','Nebbia','Neve','Foto'],
  en:['Panorama','Street','Time','Weather','Pitch','Height','Move','Back','Forward','Clear','Rain','Fog','Snow','Photo'],
  es:['Panorama','Calle','Hora','Clima','Ángulo','Altura','Mover','Atrás','Adelante','Despejado','Lluvia','Niebla','Nieve','Foto']
};
export class LakeStudio {
  readonly panel=document.createElement('details');
  street=false;
  phase:number;
  weather:Climate;
  private x=0;
  private z=3.6;
  private yaw=0;
  private height=.58;
  private tilt=-.06;
  private held=new Set<string>();
  private direction=0;
  constructor(parent:HTMLElement,phase:number,weather:Climate,private wake:()=>void){
    this.phase=phase;
    this.weather=weather==='sunset'?'clear':weather;
    const w=labels[getLang()];
    const root=this.panel;
    root.className='lake-studio';
    root.innerHTML=`<summary>◉ ${w[13]}</summary><div>
      <label>${w[2]} <output></output><input type="range" min="0" max="23.75" step=".25"></label>
      <label>${w[3]} <select>${['auto','clear','rain','fog','snow'].map((v,i)=>`<option value="${v}">${i?w[i+8]:'Auto'}</option>`).join('')}</select></label>
      <button type="button">${w[1]}</button>
      <section hidden><label>${w[4]}<input type="range" min="-60" max="60" value="-4"></label>
      <label>${w[5]}<input type="range" min=".25" max="4" step=".05" value=".58"></label>
      <small>W A S D · ↔</small><br><button type="button">${w[7]}</button> <button type="button">${w[8]}</button></section></div>`;
    parent.append(root);
    const [hour,pitch,height]=root.querySelectorAll('input');
    const [toggle,back,forward]=root.querySelectorAll('button');
    const select=root.querySelector('select')!;
    select.value=this.weather;
    select.onchange=()=>{this.weather=select.value as Climate;wake()};
    hour.value=String((12+6*phase)%24);
    hour.oninput=()=>{
      const v=Number(hour.value);
      root.querySelector('output')!.value=String(Math.floor(v)).padStart(2,'0')+':'+String(v%1*60).padStart(2,'0');
      this.phase=((v+12)%24)/6;
      wake();
    };
    hour.dispatchEvent(new Event('input'));
    toggle.onclick=()=>{
      this.street=!this.street;
      toggle.textContent=w[this.street?0:1];
      root.querySelector('section')!.hidden=!this.street;
      this.held.clear();wake();
    };
    height.oninput=()=>{this.height=Number(height.value);wake()};
    pitch.oninput=()=>{this.tilt=Number(pitch.value)*Math.PI/180;wake()};
    for(const b of [back,forward]){
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);this.direction=b===back?-1:1;wake()};
      b.onlostpointercapture=()=>{this.direction=0};
      b.onclick=e=>{if(e.detail===0){this.move(b===back?-.25:.25,0);wake()}};
    }
    window.addEventListener('keydown',this.key);
    window.addEventListener('keyup',this.key);
    window.addEventListener('blur',this.stop);
  }
  private stop=()=>{this.held.clear();this.direction=0};
  private key=(e:KeyboardEvent)=>{
    if(!this.street||!['KeyW','KeyS','KeyA','KeyD'].includes(e.code)||e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.type==='keyup')this.held.delete(e.code);
    else this.held.add(e.code);
    this.wake();
  };
  turn(dx:number){this.yaw-=dx*.008}
  private move(f:number,r:number){
    const c=Math.cos(this.yaw),s=Math.sin(this.yaw);
    this.x=T.MathUtils.clamp(this.x+r*c-f*s,-12,12);
    this.z=T.MathUtils.clamp(this.z-f*c-r*s,-12,12);
  }
  update(camera:T.PerspectiveCamera,dt:number){
    const down=(key:string)=>Number(this.held.has('Key'+key));
    this.move(dt*1.6*(this.direction+down('W')-down('S')),dt*1.6*(down('D')-down('A')));
    camera.position.set(this.x,this.height,this.z);
    camera.rotation.set(this.tilt,this.yaw,0,'YXZ');
    camera.updateMatrixWorld();
  }
  dispose(){
    window.removeEventListener('keydown',this.key);
    window.removeEventListener('keyup',this.key);
    window.removeEventListener('blur',this.stop);
    this.panel.remove();
  }
}
