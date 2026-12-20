import { test, expect } from '@playwright/test';
import { apri, nuovaPartita } from './aiuti';

test('Lago a dodici, schede leggibili e registro espandibile',async({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await apri(page,{'sdrogopoli-vista':'3d','sdrogopoli-velocita':'istantanea'});
  await page.locator('[name=demo]').evaluate(el=>(el as HTMLInputElement).click());
  for(let i=2;i<12;i++){
    const name=page.locator('input[name=p'+i+']');
    if(!await name.isVisible())await page.click('[data-add-seat]');
    await name.fill('Ospite lungo '+i);
  }
  await nuovaPartita(page);
  const list=page.locator('.lake-hud .players-list');
  await expect(list.locator('.player')).toHaveCount(12,{timeout:30000});
  await expect(list.locator('.lake-info').last()).toBeVisible();
  expect(await list.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
  for(const width of [1280,1440,1920]){
    await page.setViewportSize({width,height:width===1280?720:900});
    expect(await list.locator('.player').evaluateAll(rows=>rows.every(row=>{
      const box=row.getBoundingClientRect();
      return ['strong','.money','.lake-info'].every(sel=>{
        const item=row.querySelector(sel)!;
        const r=item.getBoundingClientRect();
        return r.height>10 && r.top>=box.top && r.bottom<=box.bottom+1 && r.right<=box.right+1;
      });
    }))).toBe(true);
  }
  await list.locator('.lake-info').last().click();
  await expect(list.locator('.player-meta').last()).toBeVisible();
  await list.locator('[data-fold]').click();
  await expect(list.locator('.player-meta').first()).toBeVisible();
  await page.locator('.lake-tools').getByRole('button',{name:'Espandi',exact:true}).click();
  await expect(page.locator('.operations .log')).toHaveClass(/long/);
  const fold=page.locator('.lake-tools button[aria-label]');
  await fold.click();
  await expect(page.locator('.operations .log')).toBeHidden();
  await fold.click();
  await expect(page.locator('.operations .log')).toBeVisible();
  await expect(page.locator('.operations .log')).toHaveClass(/long/);
});
