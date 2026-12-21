import {test,expect} from '@playwright/test';
import {apri,nuovaPartita,stato} from './aiuti';

// LAKE_MATCH=1 npm run e2e -- lago-partita --headed --workers=1
// Conta i disegni della scena, non i callback del monitor a 60 Hz.
test.use({deviceScaleFactor:2});
if(process.env.LAKE_MATCH)test('Lago Retina Ultra · dal primo turno alla classifica',async({page},info)=>{
  test.setTimeout(1800000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/shader error|VALIDATE_STATUS|GL_INVALID|WebGL: INVALID|program not valid/i.test(m.text())) errors.push(m.text())});
  await page.setViewportSize({width:1280,height:800});
  await apri(page,{'sdrogopoli-vista':'3d','sdrogopoli-tabellone':'lago','sdrogopoli-lago-ultra':'1',
    'sdrogopoli-velocita':'veloce','sdrogopoli-lago-opzioni':JSON.stringify({fps:30,scale:100}),'sdrogopoli-musica':'0'});
  await page.locator('input[name=preset][value=breve]').check();
  await page.locator('[name=t0]').selectOption('normale');
  for(let i=2;i<4;i++){
    const name=page.locator('input[name=p'+i+']');
    if(!await name.isVisible())await page.click('[data-add-seat]');
    await name.fill('CPU '+i);
  }
  await nuovaPartita(page);
  await page.locator('.board3d canvas').waitFor();
  const read=await page.locator('.board3d').evaluateHandle(el=>{
    const canvas=el.querySelector('canvas')!;
    const gl=canvas.getContext('webgl2')!;
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    const renderer=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'';
    const frames:number[]=[],busy:number[]=[],calls:number[]=[],cpu:number[]=[];
    const stalls:{frame:number;ms:number;cpu:number;busy:boolean}[]=[];
    const modes=new Set<string>();
    let prev=0,minPixels=Infinity,hidden=false;
    el.setAttribute('data-measure','');
    new MutationObserver(()=>{
      const now=performance.now();
      if(prev){
        frames.push(now-prev);
        if(el.closest('.busy'))busy.push(now-prev);
      }
      hidden ||= document.hidden;
      minPixels=Math.min(minPixels,canvas.width*canvas.height);
      const m=JSON.parse(el.getAttribute('data-measure')!);
      if(prev && now-prev>=100)stalls.push({frame:frames.length,ms:now-prev,cpu:m.cpuMs,busy:!!el.closest('.busy')});
      prev=now;
      calls.push(m.calls);cpu.push(m.cpuMs);modes.add(m.quality);
    }).observe(el,{attributes:true,attributeFilter:['data-measure']});
    return ()=>({frames,busy,calls,cpu,stalls,modes:[...modes],renderer,minPixels,hidden});
  });
  let round=0;
  for(;;){
    const s=await stato(page);
    if(s.round!==round){round=s.round;console.log('Giro',round,s.phase,s.players.length)}
    if(s.phase==='gameOver')break;
    await page.waitForTimeout(1000);
  }
  await expect(page.locator('.summary .standings li')).toHaveCount(4,{timeout:30000});
  const data=await read.evaluate(fn=>fn());
  const summary=(v:number[])=>{
    const ms=v.reduce((a,b)=>a+b,0);
    const sorted=v.slice().sort((a,b)=>a-b);
    return {n:v.length,seconds:ms/1000,fps:1000*v.length/ms,p95:sorted[Math.ceil(.95*v.length)-1],over50:v.filter(t=>t>50).length,max:sorted.at(-1)};
  };
  console.log({renderer:data.renderer,minPixels:data.minPixels,round,cpuP95:summary(data.cpu).p95,all:summary(data.frames),busy:summary(data.busy),draws:data.calls.reduce((a,b)=>a+b,0)/data.calls.length});
  console.log('Intervalli ≥100 ms',data.stalls.length,data.stalls.sort((a,b)=>b.ms-a.ms).slice(0,4));
  await info.attach('intervalli',{body:JSON.stringify(data),contentType:'application/json'});
  expect(data.modes).toEqual(['ultra']);
  expect(data.renderer).not.toMatch(/swiftshader|llvmpipe|software renderer/i);
  expect(data.minPixels).toBeGreaterThan(3000000);
  expect(data.busy.length).toBeGreaterThan(100);
  expect(data.hidden).toBe(false);
  expect(errors).toEqual([]);
});
