import { expect,test } from '@playwright/test';
import { apri,nuovaPartita } from './aiuti';

test('anteprime delle tre città, bacheca e mappa interattiva',async({page},info)=>{
  test.skip(info.project.name==='telefono','rotazione e selezione da computer');
  test.setTimeout(120000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await apri(page,{'sdrogopoli-vista':'3d'});
  for(const id of ['lago','alpi','venti']){
    await page.locator(`input[name=board][value="${id}"]`).check();
    await page.locator('[data-gallery]').click();
    await expect(page.locator('.gallery canvas')).toBeVisible({timeout:30000});
    await page.locator('.gallery input').fill('90');
    await page.locator('[data-lock]').click();
    for(const light of ['3','0','1','2']){
      await page.locator('[data-light]').selectOption(light);
      await info.attach(id+'-'+light,{body:await page.locator('.gallery canvas').screenshot(),contentType:'image/png'});
    }
    await page.locator('[data-shot]').selectOption('2');
    await page.locator('[data-focus]').click();
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-png]').click()]);
    expect(download.suggestedFilename()).toBe('Gioco-Folle-'+id+'-2.png');
    expect(await download.failure()).toBeNull();
    await page.keyboard.press('Escape');
    await expect(page.locator('.gallery')).toHaveCount(0);
  }
  await page.click('[data-tab=friends]');
  await page.locator('.goals summary').first().click();
  await page.locator('[data-cup]').click();
  await expect(page.locator('.gallery canvas')).toBeVisible();
  await page.locator('.gallery button').click();
  await nuovaPartita(page);
  await page.locator('[data-action=atlas]').click();
  await page.locator('.atlas [data-index="1"]').click();
  await expect(page.locator('.atlas')).toHaveCount(0);
  expect(errors).toEqual([]);
});
