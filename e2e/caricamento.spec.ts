import {expect,test} from '@playwright/test';
import {apri} from './aiuti';

for(const vista of ['2d','3d'])test(`il gruppo accompagna il caricamento fino al primo turno · ${vista}`,async({page})=>{
  await page.setViewportSize({width:390,height:800});
  await apri(page,{'sdrogopoli-vista':vista});
  await page.fill('[name=p0]','Ada & Leo');
  await page.fill('[name=p1]','Bruno');
  const progress=page.evaluate(()=>new Promise<number[]>(resolve=>{
    const values:number[]=[];
    const observer=new MutationObserver(()=>{
      const bar=document.querySelector<HTMLProgressElement>('.match-load progress');
      if(bar && values.at(-1)!==bar.value)values.push(bar.value);
      if(!bar && values.length){observer.disconnect();resolve(values);}
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['value']});
  }));
  await page.click('#setup-form button[type=submit]');
  const dialog=page.locator('.match-load');
  await expect(dialog.locator('.ml-seat span')).toHaveText(['Ada & Leo','Bruno']);
  await expect(dialog.locator('.ml-seat svg')).toHaveCount(0);
  // la scena 3D si carica solo per chi gioca in 3D: in 2D le figurine bastano e si parte prima
  if(vista==='3d')await expect(dialog.locator('.in-3d canvas')).toBeVisible({timeout:15000});
  await expect(page.locator('.game')).toBeVisible({timeout:30000});
  if(vista==='2d')await expect(page.locator('canvas:visible')).toHaveCount(0);
  const values=await progress;
  expect(values[0]).toBe(0);
  expect(values.at(-1)).toBe(100);
  expect(values.length).toBeGreaterThan(3);
  expect(values).toEqual([...values].sort((a,b)=>a-b));
  await expect(dialog).toHaveCount(0);
});
