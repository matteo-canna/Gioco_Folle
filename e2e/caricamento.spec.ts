import {expect,test} from '@playwright/test';
import {apri} from './aiuti';

test('il gruppo 3D accompagna il caricamento fino al primo turno',async({page})=>{
  await page.setViewportSize({width:390,height:800});
  await apri(page,{'sdrogopoli-vista':'2d'});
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
  await expect(dialog.locator('.in-3d canvas')).toBeVisible({timeout:15000});
  await expect(page.locator('.game')).toBeVisible({timeout:20000});
  const values=await progress;
  expect(values[0]).toBe(0);
  expect(values.at(-1)).toBe(100);
  expect(values.length).toBeGreaterThan(3);
  expect(values).toEqual([...values].sort((a,b)=>a-b));
  await expect(dialog).toHaveCount(0);
});
