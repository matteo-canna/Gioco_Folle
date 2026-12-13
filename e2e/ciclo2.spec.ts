import { expect,test } from '@playwright/test';
import { apri,nuovaPartita } from './aiuti';

for(const width of [360,1280])for(const id of ['lago','alpi','venti'])for(const view of ['2d','3d']){
  test(`${id} · ${view} · ${width}px`,async({page},info)=>{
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
    const metrics=await page.evaluate(async()=>{
      const frames:number[]=[];
      let prev=await new Promise<number>(r=>requestAnimationFrame(r));
      for(let i=0;i<60;i++){
        const now=await new Promise<number>(r=>requestAnimationFrame(r));
        frames.push(now-prev);
        prev=now;
      }
      frames.sort((a,b)=>a-b);
      return {browser:navigator.userAgent,dpr:devicePixelRatio,medianMs:frames[29],p95Ms:frames[56],
        bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+(r as PerformanceResourceTiming).transferSize,0)};
    });
    await info.attach('fotogrammi',{body:JSON.stringify(metrics),contentType:'application/json'});
    if(width===360){
      await page.setViewportSize({width:800,height:360});
      await action.click({trial:true});
      await expect(action).toBeInViewport({ratio:0.9});
    }
    expect(errors).toEqual([]);
  });
}

test('diario · la prima tappa si salva e si riapre',async({page})=>{
  await apri(page,{'sdrogopoli-vista':'2d'});
  await page.locator('.stage summary').first().click();
  await page.locator('.stage [data-stage]').first().click();
  await expect(page.locator('.city-tasks').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.resume-stage').first()).toBeVisible();
  await page.locator('.resume-stage').first().click();
  await expect(page.locator('.city-tasks').first()).toBeVisible();
});
