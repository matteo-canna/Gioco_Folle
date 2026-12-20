import { expect, test } from '@playwright/test';
import { apri } from './aiuti';

for (const width of [390, 1280]) {
  test('Pre-partita, scorciatoie e impostazioni a ' + width + ' px', async ({page}) => {
    await page.setViewportSize({width, height: 800});
    await page.emulateMedia({colorScheme:'dark', reducedMotion:'reduce'});
    await apri(page);
    // sul telefono le scorciatoie interne non ci sono: il modulo comincia subito sotto
    if (width > 600) for (const id of ['board-title','type-title','rules-title','who-title']) {
      await page.locator('[data-jump="' + id + '"]').click();
      await expect(page.locator('#' + id)).toBeFocused();
      await expect(page.locator('#' + id)).toBeInViewport();
    }
    else await expect(page.locator('.step-links')).toBeHidden();
    if (width <= 600) await page.locator('#rules-title').click();
    await expect(page.locator('.house-rules .rules-grid')).toBeVisible();
    await page.locator('[data-cover=settings]').click();
    const settings = page.locator('.settings-dialog');
    await expect(settings).toHaveCSS('color-scheme', 'light');
    const tabs=settings.getByRole('tab');
    await expect(tabs.first()).toHaveAttribute('aria-selected','true');
    for(const tab of await tabs.all()){
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected','true');
      await expect(settings.getByRole('tabpanel')).toHaveCount(1);
      expect(await settings.locator('form[data-settings]').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    }
    await tabs.last().press('Home');
    await expect(tabs.first()).toBeFocused();
    await expect(settings.locator('button.primary')).toBeInViewport();
    await settings.locator('button.primary').click();
    for (const tab of ['friends','about','modes']) {
      await page.locator('#tab-' + tab).click();
      await expect(page.locator('#panel-' + tab)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}

test('Lago · conserva limite FPS e dimensioni HUD',async({page})=>{
  await apri(page);
  for(let i=0;i<2;i++){
    await page.locator('[data-cover=settings]').click();
    await page.locator('#option-performance').click();
    const fps=page.locator('[data-lake=fps]');
    const hud=page.locator('[data-lake=hud]');
    if(!i){
      await fps.selectOption('30');
      await hud.press('ArrowLeft');
    }
    await expect(fps).toHaveValue('30');
    await expect(hud).toHaveValue('95');
    await page.locator('.settings-dialog button.primary').click();
  }
});
