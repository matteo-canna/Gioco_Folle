import { test, expect } from '@playwright/test';
import { apri, nuovaPartita, giocaUnPasso, stato } from './aiuti';

for (const [id,width] of [['lago',390],['alpi',820],['venti',1440]] as const) {
  test('Progetti e catene, primo giro a '+id,async ({page},info)=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:'reduce'});
    await apri(page,{'sdrogopoli-vista':'2d','sdrogopoli-tabellone':id,'sdrogopoli-velocita':'istantanea'});
    await page.click('.house-rules > summary');
    await page.check('[name=projects]');
    await page.check('[name=chains]');
    await nuovaPartita(page);
    const game=page.locator('.game');
    await expect(game).toBeVisible();
    await info.attach('Albero delle azioni',{body:await game.ariaSnapshot(),contentType:'text/plain'});
    const round=(await stato(page)).round;
    await expect.poll(async()=>{
      await giocaUnPasso(page);
      return (await stato(page)).round;
    },{timeout:60000,intervals:[200]}).toBeGreaterThan(round);
  });
}
