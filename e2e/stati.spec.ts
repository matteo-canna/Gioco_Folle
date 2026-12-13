// Gli stati di prova del ciclo 3 si aprono nel browser senza pulsanti di prova (e2e/stati.ts).
import { expect, test } from '@playwright/test';
import { loadFixture } from './stati';

const saved = (page: import('@playwright/test').Page) => page.evaluate(() => JSON.parse(localStorage.getItem('sdrogopoli-partita') ?? 'null')?.state);

for (const [name, phase] of [
  ['asta', 'auction'],
  ['scambio-aperto', null],
  ['otto-giocatori', 'roll'],
  ['fine-giri', 'gameOver'],
] as const) {
  test(`stato ${name}`, async ({ page }) => {
    const fx = await loadFixture(page, name, { prefs: { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'lenta' } });
    await expect(page.locator('.game')).toBeVisible();
    const s = await saved(page);
    const expected = JSON.parse(fx.localStorage['sdrogopoli-partita']).state;
    expect(s.players.length).toBe(expected.players.length);
    if (phase) expect(expected.phase).toBe(phase);
    if (name === 'scambio-aperto') expect(expected.trade.to).toBe(0);
  });
}
