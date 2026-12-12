import * as T from 'three';
import { City } from './city';
import { motionReduced } from '../motion';
import { t } from '../../i18n';

function trophy(count:number,total:number) {
  const root = new T.Group();
  const gold = new T.MeshStandardMaterial({color:count ? 0xffbd36 : 0xb8c9dc,metalness:.36,roughness:.23,side:T.DoubleSide});
  const base = new T.MeshStandardMaterial({color:0x19524b});
  const profile = [[0,0],[.73,0],[.74,.12],[.48,.21],[.18,.36],[.14,.86],[.34,1],[.72,1.26],[1,1.82],[1.08,2.4],[1.12,2.45],[1,2.45],[.88,1.9],[.62,1.4],[0,1.16]];
  root.add(new T.Mesh(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),48),gold));
  for(const sign of [-1,1]){
    const handle=new T.Mesh(new T.TorusGeometry(.44,.07,10,36),gold);
    handle.position.set(sign*1.04,1.77,0);
    handle.scale.y=1.28;
    root.add(handle);
  }
  const plinth = new T.Mesh(new T.CylinderGeometry(.87,1,.48,32),base);
  plinth.position.y=-.24;
  root.add(plinth);
  for(let i=0;i<total;i++){
    const gem=new T.Mesh(new T.OctahedronGeometry(.063),i<count ? gold : base);
    const a=2*Math.PI*i/total;
    gem.position.set(.95*Math.sin(a),-.2,.95*Math.cos(a));
    root.add(gem);
  }
  root.position.y=-1;
  return root;
}

export function gallery(id:string, progress?:HTMLProgressElement) {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  const scene=new T.Scene();
  const city=progress ? null : new City(id);
  const model=city?.group ?? trophy(progress!.value,progress!.max);
  const light=new T.DirectionalLight(0xffdfaf,2.5);
  light.position.set(-5,8,4);
  const rim=new T.DirectionalLight(0xffeecc,3);
  rim.position.set(4,3,-4);
  scene.add(model,light,rim,new T.HemisphereLight(0xf7fbff,0xd3aaa1,1.6));
  const camera=new T.PerspectiveCamera(36,1,.1,80);
  const dialog=document.createElement('dialog');
  dialog.className='gallery';
  const title=progress ? t('profile.title') : t('tools.preview');
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML=`<form method="dialog"><strong>${title} ${progress ? progress.value+'/'+progress.max : ''}</strong><button>${t('replay.close')}</button></form>
    <input type="range" min="-180" max="180" value="0" aria-label="${t('tools.preview')}">`;
  const slider=dialog.querySelector('input')!;
  slider.before(renderer.domElement);
  document.body.append(dialog);
  dialog.showModal();
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
  let frame=0,last=0,elapsed=0;
  function paint(now:number) {
    if(!dialog.open || document.hidden) return;
    const still=motionReduced();
    if(!still) frame=requestAnimationFrame(paint);
    if(now && now-last<40 && !still) return;
    // I ridisegni manuali (slider e resize) non muovono il tempo della simulazione.
    const dt=still || !now || !last ? 0 : Math.max(0,Math.min(.06,(now-last)/1000));
    if(now) last=now;
    elapsed+=dt;
    const angle=Number(slider.value)*Math.PI/180 + (still ? 0 : Math.sin(elapsed*.35)*.38);
    const distance=(city ? 22 : 5.9)/Math.min(1,camera.aspect);
    const tilt=city ? .86 : .21;
    camera.position.set(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt)).multiplyScalar(distance);
    camera.lookAt(0,0,0);
    city?.update(dt,still);
    renderer.render(scene,camera);
  }
  function resize(){
    cancelAnimationFrame(frame);
    const w=dialog.clientWidth-32,h=Math.min(innerHeight*.6,w);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h);
    paint(0);
  }
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',resize);
  slider.oninput=()=>{ cancelAnimationFrame(frame); paint(0); };
  dialog.onclose=()=>{
    window.removeEventListener('resize',resize);
    document.removeEventListener('visibilitychange',resize);
    cancelAnimationFrame(frame);
    renderer.dispose();
    renderer.forceContextLoss();
    dialog.remove();
  };
  resize();
}
