// Interfaccia: primo avvio guidato e schermata "Passa il telefono a…" tra due persone.
import { expect, test } from '@playwright/test';
import { apri, giocaUnPasso, nuovaPartita, stato } from './aiuti';

test('al primo avvio una guida in tre passi fa partire la partita', async ({ page }) => {
  const errori: string[] = [];
  page.on('pageerror', (e) => errori.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e')) return;
    sessionStorage.setItem('e2e', '1');
    localStorage.clear();
  });
  await page.goto('./');
  const guida = page.locator('.welcome-dialog');
  await expect(guida).toBeVisible();
  await guida.locator('input[name=welcomeName]').fill('Anna');
  await guida.locator('.welcome-choice', { hasText: 'Due computer' }).click();
  await guida.locator('[data-welcome=next]').click();
  await guida.locator('.welcome-board').nth(1).click();
  await guida.locator('[data-welcome=next]').click();
  await expect(guida).toContainText('Anna');
  await guida.locator('[data-welcome=start]').click();
  await page.locator('.game').waitFor();
  const s = (await page.evaluate(() => JSON.parse(localStorage.getItem('sdrogopoli-partita') ?? 'null')?.state)) as {
    players: { name: string; isBot: boolean }[];
  };
  expect(s.players[0].name).toBe('Anna');
  expect(s.players).toHaveLength(3);
  expect(s.players.slice(1).every((p) => p.isBot)).toBe(true);
  // la guida non torna più
  await page.reload();
  await page.locator('main').first().waitFor();
  await page.waitForTimeout(1000);
  await expect(page.locator('.welcome-dialog')).toHaveCount(0);
  expect(errori).toEqual([]);
});

test('con due persone sullo stesso telefono si passa il dispositivo', async ({ page }, info) => {
  test.skip(info.project.name === 'telefono', 'basta il computer');
  await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea' });
  await page.fill('input[name=p0]', 'Anna');
  await page.fill('input[name=p1]', 'Bruno');
  await page.selectOption('select[name=t1]', 'human');
  await nuovaPartita(page);
  const passa = page.locator('.handoff');
  await expect
    .poll(
      async () => {
        if (await passa.isVisible()) return true;
        await giocaUnPasso(page);
        return passa.isVisible();
      },
      { timeout: 60_000, intervals: [50] },
    )
    .toBe(true);
  await expect(passa).toContainText('Bruno');
  await passa.locator('[data-action=handoff]').click();
  await expect(passa).toHaveCount(0);
  expect((await stato(page)).phase).not.toBe('gameOver');
});

test('in due si può scegliere Classica senza che torni Rapida', async ({ page }) => {
  await apri(page, { 'sdrogopoli-vista': '2d' });
  await page.check('[name=preset][value=classica]');
  await expect(page.locator('[name=quick]')).not.toBeChecked();
  await page.fill('input[name=p0]', 'Ada');
  await expect(page.locator('[name=preset][value=classica]')).toBeChecked();
  await nuovaPartita(page);
  await expect(page.locator('.board .owned')).toHaveCount(0);
});
