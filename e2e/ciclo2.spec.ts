import { expect,test } from '@playwright/test';
import { apri,nuovaPartita } from './aiuti';

for(const width of [360,1280])for(const id of ['lago','alpi','venti'])for(const view of ['2d','3d']){
  test(`${id} · ${view} · ${width}px`,async({page},info)=>{
    test.setTimeout(75000);
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewportSize({width,height:800});
    await page.emulateMedia({reducedMotion:'reduce'});
    await apri(page,{'sdrogopoli-vista':view,'sdrogopoli-tabellone':id});
    await expect(page.locator('input[name=board]:checked')).toHaveValue(id);
    await nuovaPartita(page);
    const board=page.locator(view==='3d'?'.board3d canvas':'.board-'+id).first();
    await expect(board).toBeVisible({timeout:30000});
    const action=page.locator('.actions button.primary').first();
    await action.click({trial:true});
    await expect(action).toBeInViewport({ratio:0.9});
    if(view==='3d'){
      await page.locator('.board3d').evaluate(el=>el.setAttribute('data-measure',''));
      await page.locator('.board3d canvas').hover();
    }
    const metrics=await page.evaluate(async()=>{
      const frames:number[]=[];
      let prev=await new Promise<number>(r=>requestAnimationFrame(r));
      for(let i=0;i<60;i++){
        const now=await new Promise<number>(r=>requestAnimationFrame(r));
        frames.push(now-prev);
        prev=now;
      }
      frames.sort((a,b)=>a-b);
      const gpu=document.querySelector<HTMLElement>('.board3d')?.dataset.measure;
      return {gpu:gpu?JSON.parse(gpu):null,browser:navigator.userAgent,dpr:devicePixelRatio,medianMs:frames[29],p95Ms:frames[56],
        bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+(r as PerformanceResourceTiming).transferSize,0)};
    });
    console.log('Misura tabellone',id,view,width,JSON.stringify(metrics));
    await info.attach('fotogrammi',{body:JSON.stringify(metrics),contentType:'application/json'});
    if(width===360){
      await page.setViewportSize({width:800,height:360});
      // Evita che le azioni comprimano la mappa in una striscia alta appena 120 px.
      await expect.poll(async () => (await board.boundingBox())?.height ?? 0).toBeGreaterThan(290);
      await action.click({trial:true});
      await expect(action).toBeInViewport({ratio:0.9});
    }
    expect(errors).toEqual([]);
  });
}

test('diario · la prima tappa si salva e si riapre',async({page})=>{
  await apri(page,{'sdrogopoli-vista':'2d'});
  await page.locator('.city-pages .journey-stage summary').first().click();
  await page.locator('.city-pages .journey-stage [data-stage]').first().click();
  await expect(page.locator('.city-tasks').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.resume-stage').first()).toBeVisible();
  await page.locator('.resume-stage').first().click();
  await expect(page.locator('.city-tasks').first()).toBeVisible();
});

test('ripristina il 3D dopo la perdita del contesto senza cambiare partita',async({page})=>{
  test.setTimeout(75000);
  await apri(page,{'sdrogopoli-vista':'3d','sdrogopoli-velocita':'istantanea'});
  await nuovaPartita(page);
  const scene=page.locator('.board3d canvas');
  await expect(scene).toBeVisible({timeout:30000});
  const save=()=>page.evaluate(()=>localStorage.getItem('sdrogopoli-partita'));
  const before=await save();
  const old=await scene.elementHandle();
  await scene.evaluate(canvas=>{
    const gl=(canvas as HTMLCanvasElement).getContext('webgl2');
    const ext=gl?.getExtension('WEBGL_lose_context');
    if(!ext)throw Error('WEBGL_lose_context');
    ext.loseContext();
  });
  await expect.poll(()=>old!.evaluate(el=>el.isConnected)).toBe(false);
  await expect(scene).toBeVisible({timeout:30000});
  expect(await save()).toBe(before);
});
