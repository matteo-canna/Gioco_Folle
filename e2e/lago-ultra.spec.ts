import { expect,test } from '@playwright/test';
import { apri,nuovaPartita } from './aiuti';

test('Lago Ultra disegna la scena senza errori degli shader',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/shader error|VALIDATE_STATUS|GL_INVALID|WebGL: INVALID|program not valid/i.test(m.text())) errors.push(m.text())});
  await page.setViewportSize({width:1280,height:800});
  await apri(page,{'sdrogopoli-vista':'3d','sdrogopoli-lago-ultra':'1','sdrogopoli-velocita':'istantanea'});
  await nuovaPartita(page);
  const canvas=page.locator('.board3d canvas');
  await expect(canvas).toBeVisible({timeout:45000});
  await canvas.evaluate(async el=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if((el as HTMLCanvasElement).getContext('webgl2')?.isContextLost()!==false)throw Error('WebGL');
  });
  await page.click('[data-action=settings]');
  await expect(page.locator('.settings-dialog input[name=quality][value=ultra]')).toBeChecked();
  await page.locator('.settings-dialog button.primary').click();
  if(process.env.LAKE_PREVIEW)await page.screenshot({path:process.env.LAKE_PREVIEW});
  expect(errors).toEqual([]);
});
