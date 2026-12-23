// La scheda "Giocate dal telefono" è aperta a ogni arrivo sulla schermata iniziale: prima la rotella,
// poi il codice; senza rete un avviso con "Riprova".
import { expect, test, type Page } from '@playwright/test';
import { apri, nuovaPartita } from './aiuti';

const rotella = (p: Page) => p.locator('.phone-qr.open .phone-qr-wait');
const codice = (p: Page) => p.locator('.phone-qr.open .phone-qr-code svg');

async function vai(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('sdrogopoli-tutorial', '{"on":false}'));
  await page.goto('./');
}

test('la scheda è già aperta quando sparisce il caricamento, anche se la volta prima era nascosta', async ({ page }) => {
  await apri(page, { 'sdrogopoli-telefoni': '0' });
  await page.locator('#splash').waitFor({ state: 'detached' });
  expect(await page.locator('.phone-qr.open').count()).toBe(1);
  await expect(codice(page)).toBeVisible();
  // "Nascondi" vale finché si resta qui
  await page.click('[data-phone-hide]');
  await expect(page.locator('.phone-qr.open')).toHaveCount(0);
  await page.reload();
  await expect(codice(page)).toBeVisible();
});

test('la scheda c\'è anche con una partita salvata da riprendere', async ({ page }) => {
  await apri(page);
  await nuovaPartita(page);
  await expect(page.locator('.phone-qr')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-resume]')).toBeVisible();
  await expect(codice(page)).toBeVisible();
  await page.click('[data-new-game]');
  await expect(codice(page)).toBeVisible();
});

test('un telefono che si siede con una partita da riprendere apre la nuova partita', async ({ context }) => {
  const page = await context.newPage();
  await apri(page);
  await nuovaPartita(page);
  await page.goto('./?rete=locale');
  await expect(page.locator('[data-resume]')).toBeVisible();
  const code = (await page.locator('[data-phone-code]').textContent())!.trim();
  const telefono = await context.newPage();
  await telefono.goto(`./?rete=locale#tavolo=${code}`);
  await telefono.locator('[data-ready]').waitFor();
  await expect(page.locator('#setup-form')).toBeVisible();
  await expect(page.locator('.setup-row[data-phone]')).toHaveCount(1);
});

test('rotella finché la rete non risponde, poi avviso, e il codice compare da solo', async ({ page }) => {
  let rete = false;
  await page.routeWebSocket(/^wss:/, (ws) => { if (!rete) void ws.close(); });
  await vai(page);
  await expect(rotella(page)).toBeVisible();
  await expect(rotella(page)).toHaveText('Codice QR in preparazione…');
  await expect(page.locator('.phone-qr [data-phone-retry]')).toBeVisible({ timeout: 25_000 });
  await expect(rotella(page)).toHaveCount(0);
  rete = true;
  await page.click('[data-phone-retry]');
  await expect(codice(page)).toBeVisible({ timeout: 5_000 });
});

test('se il codice della rete non si scarica, "Riprova" lo riprende', async ({ page }) => {
  await page.routeWebSocket(/^wss:/, () => {});
  let rotto = true;
  await page.route(/assets\/trystero-/, (r) => (rotto ? r.abort() : r.continue()));
  await vai(page);
  await expect(page.locator('.phone-qr [data-phone-retry]')).toBeVisible();
  rotto = false;
  // indirizzo diverso: alcuni browser ricordano il primo errore
  const nuovo = page.waitForRequest(/assets\/trystero-.*\?r=/);
  await page.click('[data-phone-retry]');
  await nuovo;
  // se fallisce, il messaggio dice che cosa mostrava la scheda
  await expect(page.locator('.phone-qr')).toContainText('Inquadra con la fotocamera', { timeout: 15_000 });
  await expect(codice(page)).toBeVisible();
});

test('se il codice della rete non si scarica, si riprova anche da soli', async ({ page }) => {
  await page.routeWebSocket(/^wss:/, () => {});
  let rotto = true;
  await page.route(/assets\/trystero-/, (r) => (rotto ? r.abort() : r.continue()));
  await vai(page);
  await expect(page.locator('.phone-qr [data-phone-retry]')).toBeVisible();
  rotto = false;
  await expect(page.locator('.phone-qr')).toContainText('Inquadra con la fotocamera', { timeout: 15_000 });
});
