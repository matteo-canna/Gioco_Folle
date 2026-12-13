// App installabile e offline.
import { expect, test } from '@playwright/test';
import { apri } from './aiuti';

test('installabile e giocabile senza rete', async ({ page, context }) => {
  const requests = new Set<string>();
  context.on('request', (req) => {
    if (/^https?:/.test(req.url())) requests.add(new URL(req.url()).origin);
  });
  await apri(page, { 'sdrogopoli-vista': '2d' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect([...requests]).toEqual([new URL(page.url()).origin]);
  await page.reload();
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  expect(installabilityErrors).toEqual([]);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#setup-form')).toBeVisible();
  const fonts = await page.evaluate(async () => Promise.all(
    ['Fraunces', 'Plus Jakarta Sans', 'JetBrains Mono'].map(async (name) =>
      (await document.fonts.load('700 18px "' + name + '"', 'Èé ¿Qué? 1.234 €')).length > 0),
  ));
  expect(fonts).toEqual([true, true, true]);
  await page.click('#setup-form button[type=submit]');
  await expect(page.locator('.board')).toBeVisible();
});
