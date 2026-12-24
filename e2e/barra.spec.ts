// La barra del turno e le schede dei giocatori restano sempre in vista sul computer.
// WebKit (app per Mac, Safari) ritaglia gli elementi fissi che stanno dentro un pannello che scorre:
// la barra c'era, si poteva anche premere, ma non si vedeva più e la partita sembrava bloccata.
// Chromium non ha questo difetto, quindi qui si controlla la causa: nessun elemento fisso in un pannello che scorre.
import { expect, test, type Page } from '@playwright/test';
import { apri, giocaUnPasso, nuovaPartita } from './aiuti';
import { loadFixture } from './stati';

const intrappolati = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.game *')]
  .filter((el) => getComputedStyle(el).position === 'fixed' && el.getClientRects().length)
  .flatMap((el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/auto|scroll|hidden|clip/.test(s.overflowX + s.overflowY)) return [`${el.className} dentro ${p.className}`];
    }
    return [];
  }));

for (const width of [1000, 1280, 1600]) for (const vista of ['2d', '3d']) {
  test(`barra e giocatori fuori dai pannelli che scorrono (${vista}, ${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await loadFixture(page, 'costruzione', { prefs: { 'sdrogopoli-vista': vista } });
    await expect(page.locator('.game .turn')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.players-list .player').first()).toBeInViewport();
    expect(await intrappolati(page)).toEqual([]);
  });
}

test('ridimensionando la finestra le schede dei giocatori cambiano posto e la partita continua', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await loadFixture(page, 'costruzione', { prefs: { 'sdrogopoli-vista': '2d' } });
  await expect(page.locator('.game > .players-list')).toBeVisible();
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(page.locator('.side > .players-list')).toBeVisible();
  await page.setViewportSize({ width: 1400, height: 800 });
  await expect(page.locator('.game > .players-list')).toBeVisible();
  expect(await intrappolati(page)).toEqual([]);
});

test('la barra e le schede restano gli stessi elementi dopo una mossa', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await loadFixture(page, 'costruzione', { prefs: { 'sdrogopoli-vista': '2d' } });
  // un elemento nuovo in WebKit compare in ritardo mentre volano dadi, monete e frasi: la barra è sempre la stessa
  const barra = await page.locator('.turn').elementHandle();
  const scheda = await page.locator('.player').first().elementHandle();
  await page.locator('.turn [data-action=endTurn]').click();
  await expect(page.locator('.turn [data-action=endTurn]')).toHaveCount(0);
  expect(await barra!.evaluate((el) => el.isConnected)).toBe(true);
  expect(await scheda!.evaluate((el) => el.isConnected)).toBe(true);
});

// Caserma, asta e carte hanno i pulsanti nel pannello: tornano in vista anche se si stava leggendo il registro.
test('una scelta nel pannello torna in vista anche con il registro aperto in basso', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 620 });
  await loadFixture(page, 'costruzione', { prefs: { 'sdrogopoli-vista': '2d' } });
  const side = page.locator('.side');
  await side.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  expect(await side.evaluate((el) => el.scrollTop)).toBeGreaterThan(50);
  await page.locator('.turn [data-action=openTrade]').click();
  await expect(page.locator('.side .trade-editor')).toBeVisible();
  expect(await side.evaluate((el) => el.scrollTop)).toBe(0);
});

// Finestra coperta o ridotta a metà mossa: il browser ferma i disegni; quando torna, la partita riprende.
test('finestra nascosta durante una mossa: al ritorno si gioca ancora', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await apri(page, { 'sdrogopoli-vista': '3d' });
  await nuovaPartita(page);
  await page.locator('.board3d canvas').waitFor();
  await page.locator('.turn [data-action=roll]:enabled').waitFor();
  await giocaUnPasso(page);
  await expect(page.locator('.game.busy')).toHaveCount(1);
  const nascosta = (v: boolean) => page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  await nascosta(true);
  await page.waitForTimeout(1500);
  await nascosta(false);
  await expect(page.locator('.game.busy')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator('.game .actions button:enabled').first()).toBeVisible();
});

// Ogni scelta con pulsanti semplici ha i pulsanti nella barra, interi, anche nella finestra più piccola dell'app.
for (const [stato, azione] of [['asta', 'pass'], ['carta', 'chooseCard'], ['caserma', 'payJailFine'], ['scambio-aperto', 'rejectTrade'], ['costruzione', 'endTurn']]) {
  test(`pulsanti nella barra: ${stato}`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 700 });
    await loadFixture(page, stato, { prefs: { 'sdrogopoli-vista': '2d' } });
    await expect(page.locator(`.turn [data-action=${azione}]`).first()).toBeInViewport({ ratio: 1 });
    const fuori = await page.locator('.turn').evaluate((turn) => {
      const box = turn.getBoundingClientRect();
      return [...turn.querySelectorAll<HTMLElement>('button')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom || b.scrollWidth > b.clientWidth + 1;
      }).map((b) => b.textContent);
    });
    expect(fuori).toEqual([]);
  });
}
