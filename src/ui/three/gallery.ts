import * as T from 'three';
import { City, skyAt } from './city';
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
  const city=progress ? null : new City(id,true);
  const model=city?.group ?? trophy(progress!.value,progress!.max);
  const light=new T.DirectionalLight(0xffdfaf,2.5);
  light.position.set(-5,8,4);
  const rim=new T.DirectionalLight(0xffeecc,3);
  rim.position.set(4,3,-4);
  const hemisphere=new T.HemisphereLight(0xf7fbff,0xd3aaa1,1.6);
  scene.add(model,light,rim,hemisphere);
  const camera=new T.PerspectiveCamera(36,1,.1,80);
  const dialog=document.createElement('dialog');
  dialog.className='gallery';
  const title=progress ? t('profile.title') : t('tools.preview');
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML=`<form method="dialog"><strong>${title} ${progress ? progress.value+'/'+progress.max : ''}</strong><button>${t('replay.close')}</button></form>
    <input type="range" min="-180" max="180" value="0" aria-label="${t('tools.preview')}">`;
  const slider=dialog.querySelector('input')!;
  slider.before(renderer.domElement);
  const target=new T.Vector3();
  let shot=0, locked=false, focus=false;
  const studio=document.createElement('div');
  studio.className='photo-tools';
  if(city){
    dialog.append(studio);
    studio.innerHTML=`<label>${t('studio.frame')} <select data-shot>${(['panorama','village','close'] as const).map((v,i)=>`<option value="${i}">${t(`studio.${v}`)}</option>`).join('')}</select></label>
      <label>${t('studio.light')} <select data-light>${(['noon','sunset','night','dawn'] as const).map((v,i)=>`<option value="${i}">${t(`studio.${v}`)}</option>`).join('')}</select></label>
      <button data-lock aria-pressed="false">${t('studio.lock')}</button>
      <button data-focus aria-pressed="false">${t('studio.focus')}</button>
      <button data-png class="primary">${t('studio.png')}</button>`;
    const lightSelect=studio.querySelector<HTMLSelectElement>('[data-light]')!;
    const setLight=()=>{
      const k=skyAt(+lightSelect.value);
      scene.background=new T.Color(k.bg);
      light.color.set(k.sunColor);
      light.intensity=k.sun;
      light.position.set(-6*Math.cos(k.sunAngle),3+k.sun*2,5*Math.sin(k.sunAngle));
      rim.intensity=.7*(1-k.night);
      hemisphere.intensity=k.hemi;
      hemisphere.color.set(k.hemiSky);
      hemisphere.groundColor.set(k.hemiGround);
      city.setNight(k.night,k.sunAngle);
    };
    setLight();
    lightSelect.onchange=()=>{setLight(); redraw();};
    studio.querySelector<HTMLSelectElement>('[data-shot]')!.onchange=e=>{
      shot=Number((e.target as HTMLSelectElement).value);
      const points=id==='lago' ? [[-.6,-2],[-1.64,2.44]] : id==='alpi' ? [[0,0],[1.35,-2.16]] : [[-.9,-.6],[1.94,-1.7]];
      const [x,z]=points[shot-1]??[0,0];
      target.set(x,shot===0?0:.32,z);
      redraw();
    };
    studio.querySelector<HTMLButtonElement>('[data-lock]')!.onclick=function(){
      locked=!locked;
      (this as HTMLButtonElement).ariaPressed=String(locked);
      redraw();
    };
    studio.querySelector<HTMLButtonElement>('[data-focus]')!.onclick=function(){
      focus=!focus;
      (this as HTMLButtonElement).ariaPressed=String(focus);
      redraw();
    };
    studio.querySelector<HTMLButtonElement>('[data-png]')!.onclick=()=>{
      paintSnapshot();
      const a=document.createElement('a');
      a.href=preview.toDataURL('image/png');
      a.download=`Gioco-Folle-${id}-${shot}.png`;
      a.click();
    };
  }
  const preview=document.createElement('canvas');
  preview.hidden=true;

  function paintSnapshot(){
    renderer.render(scene,camera);
    const src=renderer.domElement;
    const w=preview.width=src.width,h=preview.height=src.height;
    const ctx=preview.getContext('2d')!;
    ctx.drawImage(src,0,0);
    if(!focus) return;
    const mask=ctx.createLinearGradient(0,0,0,h);
    for(const [u,a] of [[0,0],[.35,1],[.7,1],[1,0]]) mask.addColorStop(u,'rgba(0,0,0,'+a+')');
    ctx.globalCompositeOperation='destination-in';
    ctx.fillStyle=mask;
    ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation='destination-over';
    ctx.filter='blur(4px)';
    ctx.drawImage(src,0,0);
  }
  function redraw(){cancelAnimationFrame(frame); paint(0);}
  document.body.append(dialog);
  dialog.showModal();
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
  let frame=0,last=0,elapsed=0;
  function paint(now:number) {
    if(!dialog.open || document.hidden) return;
    const still=motionReduced() || locked;
    if(!still) frame=requestAnimationFrame(paint);
    if(now && now-last<40 && !still) return;
    // I ridisegni manuali (slider e resize) non muovono il tempo della simulazione.
    const dt=still || !now || !last ? 0 : Math.max(0,Math.min(.06,(now-last)/1000));
    if(now) last=now;
    elapsed+=dt;
    const preset=shot===2 ? (id==='lago' ? -.86 : id==='alpi' ? .35 : .46) : 0;
    const angle=preset+Number(slider.value)*Math.PI/180 + (still ? 0 : Math.sin(elapsed*.35)*.38);
    const distance=(city ? [21,12,6][shot] : 5.9)/Math.min(1,camera.aspect);
    const tilt=city ? [.86,.64,.45][shot] : .21;
    camera.position.set(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt)).multiplyScalar(distance);
    camera.position.add(target);
    camera.lookAt(target);
    city?.update(dt,still);
    if(focus && renderer.domElement.isConnected)renderer.domElement.replaceWith(preview);
    if(!focus && preview.isConnected)preview.replaceWith(renderer.domElement);
    preview.hidden=!focus;
    if(focus)paintSnapshot();
    else renderer.render(scene,camera);
  }
  function resize(){
    cancelAnimationFrame(frame);
    const w=dialog.clientWidth-32,h=Math.min(innerHeight*.6,w);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h);
    preview.style.width=w+"px";
    paint(0);
  }
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',resize);
  slider.oninput=redraw;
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
