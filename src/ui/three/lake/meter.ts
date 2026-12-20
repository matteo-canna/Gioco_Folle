import type {WebGLRenderer} from 'three';

export function stats(ms:number[]){
  const sorted=ms.slice().sort((a,b)=>a-b);
  const total=ms.reduce((a,b)=>a+b,0);
  return {frames:ms.length,seconds:total/1000,fps:total?ms.length*1000/total:0,
    meanMs:total/(ms.length||1),p95:sorted[Math.ceil(ms.length*.95)-1]??0,
    over50:ms.filter(v=>v>50).length};
}

export class LakeMeter {
  private panel=document.createElement('aside');
  private graph=document.createElement('canvas');
  private output=document.createElement('pre');
  private samples:number[]=[];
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
  private report={};
  private complete=false;
  running=false;
  constructor(private renderer:WebGLRenderer,private wake:()=>void){
    this.gl=renderer.getContext() as WebGL2RenderingContext;
    this.panel.hidden=true;
    this.panel.className='lake-meter';
    this.panel.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:12px;max-width:95vw;background:#162433f5;color:white;padding:10px;border-radius:12px;z-index:5000';
    this.graph.width=280;this.graph.height=38;
    this.output.style.cssText='font:12px/1.45 monospace;margin:4px 0;color:white';
    const save=document.createElement('button'),close=document.createElement('button');
    this.run.textContent='Test 60 s';
    this.run.onclick=()=>{
      if(this.running){this.running=false;this.run.textContent='Test 60 s';return;}
      this.reset();this.running=true;this.run.textContent='Stop';this.wake();
    };
    save.textContent='JSON';
    save.onclick=()=>{
      const link=document.createElement('a');
      link.download='lago-fps.json';
      link.href=URL.createObjectURL(new Blob([JSON.stringify({...this.report,...stats(this.samples),intervalsMs:this.samples})],{type:'application/json'}));
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    };
    close.textContent='×';close.setAttribute('aria-label','Chiudi');
    close.onclick=()=>this.hide();
    this.panel.append(this.graph,this.output,this.run,save,close);
    document.body.append(this.panel);
    document.addEventListener('toggle',this.settings,true);
    document.addEventListener('visibilitychange',this.visibility);
  }
  private reset(){
    this.maxPressure=0;this.minPixels=Infinity;
    this.complete=false;this.samples.length=0;this.previous=this.refresh=this.start=0;
    this.cpu=0;this.gpu=null;this.report={};
  }
  private visibility=()=>{if(document.hidden)this.hide();};
  private hide(){
    this.running=false;this.panel.hidden=true;this.run.textContent='Test 60 s';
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
    if(this.previous)this.samples.push(now-this.previous);
    this.previous=now;
    const {width,height}=this.renderer.domElement;
    this.maxPressure=Math.max(this.maxPressure,pressure);
    this.minPixels=Math.min(this.minPixels,width*height);
    if(now<this.refresh)return;
    this.refresh=now+300;
    if(!this.running && this.samples.length>600)this.samples.splice(0,this.samples.length-600);
    const s=stats(this.samples);
    if(this.running && s.seconds>=60){this.complete=true;this.running=false;this.run.textContent='↻ 60 s';}
    const {render,memory}=this.renderer.info;
    this.report={maxPressure:this.maxPressure,minPixels:this.minPixels,device:this.device,width,height,quality,pressure,cpuMs:this.cpu,gpuMs:this.gpu,calls:render.calls,triangles:render.triangles,...memory};
    this.output.textContent=[
      s.fps.toFixed(1)+' FPS · '+s.meanMs.toFixed(1)+' ms · '+s.seconds.toFixed(1)+' s',
      'P95 '+s.p95.toFixed(1)+' ms · >50 ms × '+s.over50,
      'CPU '+this.cpu.toFixed(1)+' ms · GPU '+(this.gpu?.toFixed(1)??'—')+' ms',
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
    this.hide();this.panel.remove();
    document.removeEventListener('toggle',this.settings,true);
    document.removeEventListener('visibilitychange',this.visibility);
  }
}
