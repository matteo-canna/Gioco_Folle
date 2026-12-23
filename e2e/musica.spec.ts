import {test,expect} from '@playwright/test';
import {apri,nuovaPartita} from './aiuti';

test('musica · originale, si accende e si spegne e la scelta resta',async({page})=>{
  const esterni:string[]=[];
  page.on('request',r=>{if(/\.(mp3|ogg|m4a|wav)(\?|$)/.test(r.url()))esterni.push(r.url());});
  await apri(page,{'sdrogopoli-vista':'2d'});
  await nuovaPartita(page);
  const music=page.locator('[data-action=toggleMusic]:visible').first();
  await music.waitFor();
  const prima=await music.getAttribute('aria-pressed');
  await music.click();
  await expect(music).not.toHaveAttribute('aria-pressed',prima!);
  const dopo=await music.getAttribute('aria-pressed');
  await page.reload();
  await page.locator('[data-resume]').click();
  await expect(page.locator('[data-action=toggleMusic]:visible').first()).toHaveAttribute('aria-pressed',dopo!);
  await page.locator('[data-action=settings]:visible').first().click();
  await page.locator('#option-audio').click();
  await expect(page.locator('input[name=musicVolume]')).toBeVisible();
  await expect(page.locator('select[name=track]')).toHaveCount(0);
  // la musica nasce nel browser: nessun brano scaricato
  expect(esterni).toEqual([]);
});
