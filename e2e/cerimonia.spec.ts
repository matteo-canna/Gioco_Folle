import { test, expect } from '@playwright/test';
import { apri } from './aiuti';
import { loadFixture } from './stati';

test('il podio usa i personaggi della classifica anche a 360 px', async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  await loadFixture(page,'fine-giri',{prefs:{'sdrogopoli-vista':'2d'}});
  const podium=page.locator('.final-podium').first();
  await expect(podium).toBeAttached();
  const names=await page.locator('.standings').first().locator('li > strong').allTextContents();
  expect(names.length).toBeGreaterThan(1);
  await expect(podium.locator('b')).toHaveText(names.slice(0,3).map(n=>n.trim()));
  await expect(podium.locator('.portrait-img')).toHaveCount(Math.min(3,names.length));
});

test('allenamento con suggerimento e confronto delle mosse',async({page})=>{
  await apri(page);
  const training=page.locator('[data-practice]');
  if(!await training.isVisible())await page.locator('#tab-modes').click();
  await training.locator(':scope > summary').click();
  const tasks=training.locator('[data-exercise]');
  await expect(tasks).toHaveCount(12);
  const first=tasks.first();
  await first.locator('summary').click();
  await first.locator('[data-practice-hint]').click();
  await expect(first.locator('ol li')).toHaveCount(1);
  await first.locator('[data-attempt]').first().click();
  await expect(first.locator('section[aria-live]')).toContainText(/✓|✗/,{timeout:20000});
  await expect(first).not.toHaveAttribute('aria-busy','true');
});
