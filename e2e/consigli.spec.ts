// Consiglio del banchiere e avvisi di pericolo durante la partita.
import { expect, test } from '@playwright/test';
import { apri, nuovaPartita, stato } from './aiuti';

test('il banchiere consiglia la mossa e la fa con un tocco; il tasto C lo riapre', async ({ page }) => {
  const errori: string[] = [];
  page.on('pageerror', (e) => errori.push(e.message));
  await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea' });
  await nuovaPartita(page);
  const consiglio = page.locator('[data-action=advice]:visible').first();
  await expect(consiglio).toBeVisible();
  await consiglio.click();
  await expect(page.locator('.advice:visible')).toContainText('Lancia i dadi');
  const prima = (await stato(page)).round;
  await page.locator('[data-action=adviceDo]:visible').first().click();
  // il lancio è avvenuto: il consiglio si chiude e si può chiedere di nuovo
  await expect(page.locator('.advice:visible')).toHaveCount(0);
  expect((await stato(page)).round).toBeGreaterThanOrEqual(prima);
  if (test.info().project.name !== 'telefono') {
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await expect(page.locator('[data-action=advice]:visible').first()).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('c');
    await expect(page.locator('.advice:visible')).toBeVisible();
    await page.keyboard.press('c');
    await expect(page.locator('.advice:visible')).toHaveCount(0);
  }
  expect(errori).toEqual([]);
});
