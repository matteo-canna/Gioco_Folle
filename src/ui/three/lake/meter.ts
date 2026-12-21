import {lakePrefs} from '../../lakePrefs'; import {getLang} from '../../../i18n';
import {readPower,type Power} from './timing';
import type {WebGLRenderer} from 'three';

export function stats(ms:number[]){
  const sorted=ms.slice().sort((a,b)=>a-b);
  const total=ms.reduce((a,b)=>a+b,0);
  return {frames:ms.length,seconds:total/1000,fps:total?ms.length*1000/total:0,
    meanMs:total/(ms.length||1),p95:sorted[Math.ceil(ms.length*.95)-1]??0,
    over50:ms.filter(v=>v>50).length};
}

export function drift(ms:number[]){
  if(ms.reduce((a,b)=>a+b,0)<120000)return null;
  function minute(i:number,step:number){
    let t=0,n=0;
    while(t<60000){t+=ms[i];i+=step;n++;}
    return n*1000/t;
  }
  const first=minute(0,1),last=minute(ms.length-1,-1);
  return {first,last,dropPercent:100*(first-last)/first};
}

export class LakeMeter {
  private panel=document.createElement('aside');
  private graph=document.createElement('canvas');
  private output=document.createElement('pre');
  private samples:number[]=[];
  private cpuTotal=0;
  private cpuPeak=0;
  private cpuCount=0;
  private cpuOverBudget=0;
  private maxPressure=0;
  private minPixels=Infinity;
  private previous=0;
  private refresh=0;
  private start=0;
  private cpu=0;
  private gpu:number|null=null;
  private gl:WebGL2RenderingContext;
  private timer:{TIME_ELAPSED_EXT:number;GPU_DISJOINT_EXT:number}|null=null;
  private pending?:WebGLQuery;
  private measuring=false;
  private device='';
  private run=document.createElement('button');
  private save=document.createElement('button');
  private report={};
  private complete=false;
  private duration=60;
  private long=document.createElement('button');
  private history:object[]=[];
  private power:Power|null=null;
  private nextProbe=0;
  private generation=0;
  private elapsed=0;
  private slice=0;
  running=false;
  private badge=document.createElement('output');
  private count=0;
  private since=0;
  constructor(private renderer:WebGLRenderer,private wake:()=>void){
    this.badge.style.cssText='position:absolute;top:68px;left:50%;transform:translateX(-50%);background:#312237dc;color:white;padding:3px 9px;border-radius:12px;pointer-events:none;z-index:3';
    this.badge.hidden=true;
    renderer.domElement.parentElement?.append(this.badge);
    this.gl=renderer.getContext() as WebGL2RenderingContext;
    this.panel.hidden=true;
    this.panel.className='lake-meter';
    this.panel.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:12px;max-width:95vw;background:#162433f5;color:white;padding:10px;border-radius:12px;z-index:5000';
    this.graph.width=280;this.graph.height=38;
    this.output.style.cssText='font:12px/1.45 monospace;margin:4px 0;color:white';
    const save=this.save,close=document.createElement('button');
    this.run.textContent='Test 60 s';
    this.long.textContent='15 min';
    const start=(duration:number)=>{
      if(this.running){this.finish();return;}
      this.reset();this.duration=duration;
      this.running=true;this.run.textContent='Stop';this.long.hidden=true;this.wake();
    };
    this.run.onclick=()=>start(60);
    this.long.onclick=()=>start(900);
    save.textContent='JSON';
    save.onclick=()=>{
      const link=document.createElement('a');
      link.download='lago-fps.json';
      link.href=URL.createObjectURL(new Blob([JSON.stringify({duration:this.duration,drift:drift(this.samples),softwareRenderer:/swiftshader|llvmpipe|software renderer|softpipe/i.test(this.device),history:this.history,...this.report,...stats(this.samples),intervalsMs:this.samples})],{type:'application/json'}));
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    };
    close.textContent='×';close.setAttribute('aria-label','Chiudi');
    close.onclick=()=>this.hide();
    this.panel.append(this.graph,this.output,this.run,this.long,save,close);
    document.body.append(this.panel);
    document.addEventListener('toggle',this.settings,true);
    document.addEventListener('visibilitychange',this.visibility);
  }
  private finish(){
    this.complete=true;this.running=false;this.long.hidden=false;
    this.run.textContent='↻ 60 s';
  }
  private reset(){
    this.output.textContent='…';
    this.graph.getContext('2d')?.clearRect(0,0,280,38);
    this.save.disabled=true;
    this.generation++;this.elapsed=this.slice=this.nextProbe=0;this.history=[];this.power=null;
    this.maxPressure=0;this.minPixels=Infinity;
    this.complete=false;this.samples.length=0;this.previous=this.refresh=this.start=0;
    this.cpuTotal=this.cpuPeak=this.cpuCount=this.cpuOverBudget=0;
    this.cpu=0;this.gpu=null;this.report={};
  }
  private visibility=()=>{if(document.hidden)this.hide();};
  private hide(){
    this.generation++;this.long.hidden=false;this.running=false;this.panel.hidden=true;this.run.textContent='Test 60 s';
    if(this.pending)this.gl.deleteQuery(this.pending);
    this.pending=undefined;
  }
  private settings=(e:Event)=>{
    const dialog=e.target;
    if(!(dialog instanceof HTMLDialogElement)||!dialog.open)return;
    const hint=dialog.querySelector('[data-quality-hint]');
    if(!hint||dialog.querySelector('.lake-fps'))return;
    const button=document.createElement('button');
    button.type='button';button.className='lake-fps';button.textContent='FPS · Test 60 s';
    button.onclick=()=>{
      dialog.close();
      this.hide();this.reset();this.panel.hidden=false;
      const gl=this.gl,debug=gl.getExtension('WEBGL_debug_renderer_info');
      this.device=gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      this.timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      this.wake();
    };
    hint.after(button);
  };
  begin(){
    if(this.badge.hidden===!!lakePrefs.counter){
      this.badge.hidden=!lakePrefs.counter;
      this.since=performance.now();this.count=0;
      this.badge.textContent='… FPS';
    }
    if(lakePrefs.counter){
      const now=performance.now();
      if(now-this.since>=1000){
        this.badge.textContent=Math.round(1000*this.count/(now-this.since))+' FPS';
        this.since=now;this.count=0;
      }
      this.count++;
    }
    if(this.panel.hidden||this.complete)return;
    this.start=performance.now();
    const gl=this.gl,t=this.timer;
    if(!t)return;
    if(this.pending && gl.getQueryParameter(this.pending,gl.QUERY_RESULT_AVAILABLE)){
      this.gpu=gl.getParameter(t.GPU_DISJOINT_EXT)?null:gl.getQueryParameter(this.pending,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(this.pending);this.pending=undefined;
    }
    if(!this.pending && this.start>=this.refresh){
      const q=gl.createQuery();
      if(q){this.pending=q;gl.beginQuery(t.TIME_ELAPSED_EXT,q);this.measuring=true;}
    }
  }
  end(quality:string,pressure:number){
    if(!this.start)return;
    if(this.measuring){this.gl.endQuery(this.timer!.TIME_ELAPSED_EXT);this.measuring=false;}
    const now=this.start;this.start=0;
    this.cpu=performance.now()-now;
    this.cpuTotal+=this.cpu;
    this.cpuPeak=Math.max(this.cpuPeak,this.cpu);
    this.cpuCount++;
    if(this.cpu>1000/30)this.cpuOverBudget++;
    if(this.previous){
      this.samples.push(now-this.previous);
      this.elapsed+=now-this.previous;
    }
    this.previous=now;
    const {width,height}=this.renderer.domElement;
    this.maxPressure=Math.max(this.maxPressure,pressure);
    this.minPixels=Math.min(this.minPixels,width*height);
    if(!this.samples.length)return;
    const done=this.running && this.elapsed>=this.duration*1000;
    if(!done && now<this.refresh)return;
    this.refresh=now+400;
    if(!this.running && this.samples.length>600)this.samples.splice(0,this.samples.length-600);
    // Finestra mobile durante la prova, riepilogo completo una sola volta.
    const s=stats(done?this.samples:this.samples.slice(-300));
    if(done)this.finish();
    if(now>=this.nextProbe){
      const epoch=this.generation;
      this.nextProbe=now+3000;
      void readPower().then(p=>{if(epoch===this.generation)this.power=p;});
    }
    const {render,memory}=this.renderer.info;
    if((this.running||done) && (done || this.elapsed>=this.history.length*5000)){
      this.history.push({at:this.elapsed/1000,...stats(this.samples.slice(this.slice)),width,height,quality,pressure,
        cpuMs:this.cpu,gpuMs:this.gpu,calls:render.calls,triangles:render.triangles,power:this.power});
      this.slice=this.samples.length;
    }
    this.report={cpuMeanMs:this.cpuTotal/this.cpuCount,cpuPeakMs:this.cpuPeak,
      cpuOver33:this.cpuOverBudget,limit:lakePrefs.energy?30:lakePrefs.fps,power:this.power,maxPressure:this.maxPressure,minPixels:this.minPixels,device:this.device,width,height,quality,pressure,cpuMs:this.cpu,gpuMs:this.gpu,calls:render.calls,triangles:render.triangles,...memory};
    this.save.disabled=false;
    this.output.textContent=[
      ...(done?[({it:'Limite consigliato',en:'Suggested cap',es:'Límite recomendado'})[getLang()]+' · '+(s.p95<=17?60:s.p95<=22?45:30)+' FPS'+(s.p95>34?' ⚠':'')]:[]),
      s.fps.toFixed(1)+' FPS · '+s.meanMs.toFixed(1)+' ms · '+(this.elapsed/1000).toFixed(1)+' s',
      'P95 '+s.p95.toFixed(1)+' ms · >50 ms × '+s.over50,
      'CPU '+this.cpu.toFixed(1)+' ms · GPU '+(this.gpu?.toFixed(1)??'—')+' ms',
      ...(this.power?['Mac · '+(this.power.thermal??'—')+' · CPU '+(this.power.speed??'—')+'% · sched. '+(this.power.scheduler??'—')+'%']:[]),
      render.calls+' draw · '+render.triangles+' △',
      width+'×'+height+' · '+quality+' · L'+pressure+(this.maxPressure>pressure?' (max '+this.maxPressure+')':'')
    ].join('\n');
    const ctx=this.graph.getContext('2d')!;
    ctx.clearRect(0,0,280,38);
    this.samples.slice(-140).forEach((v,i)=>{
      ctx.fillStyle=v>50?'#ff604c':v>20?'#ffc672':'#70efce';
      ctx.fillRect(i*2,38,2,-Math.min(38,v*.7));
    });
  }
  dispose(){
    this.badge.remove();this.hide();this.panel.remove();
    document.removeEventListener('toggle',this.settings,true);
    document.removeEventListener('visibilitychange',this.visibility);
  }
}
