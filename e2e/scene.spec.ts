import { expect, test } from '@playwright/test';
import { apri, nuovaPartita } from './aiuti';

// Le scene del tavolo (src/ui/scene.ts): si vedono, non prendono i tocchi, spariscono da sole.
const spia = () => {
  const w = window as unknown as { scene: string[] };
  w.scene = [];
  new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
    if (n.parentElement?.id === 'scena') w.scene.push((n as HTMLElement).className);
  }))).observe(document.body, { childList: true, subtree: true });
};
const viste = () => (window as unknown as { scene: string[] }).scene;

test('il lancio mostra i dadi in volo, senza bloccare i tocchi e senza lasciare resti', async ({ page }) => {
  await apri(page, { 'sdrogopoli-vista': '2d' });
  await nuovaPartita(page);
  await page.evaluate(spia);
  await page.locator('.actions [data-action=roll]').first().click();
  await expect.poll(() => page.evaluate(viste)).toContain('sc-die');
  await expect(page.locator('#scena')).toHaveCSS('pointer-events', 'none');
  await expect(page.locator('#scena > *')).toHaveCount(0, { timeout: 15000 });
});

test('con il movimento ridotto le scene non partono', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await apri(page, { 'sdrogopoli-vista': '2d' });
  await nuovaPartita(page);
  await page.evaluate(spia);
  await page.locator('.actions [data-action=roll]').first().click();
  await expect(page.locator('.actions [data-action=roll]')).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(viste)).toEqual([]);
});
