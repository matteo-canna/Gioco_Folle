// Ciclo 3 nel browser: ripresa dalla copia protetta e profilo passato a un altro dispositivo col QR.
import { expect, test } from '@playwright/test';
import { apri, giocaUnPasso, nuovaPartita, stato } from './aiuti';

test('senza il salvataggio di sempre la partita riprende dalla copia protetta, al punto giusto', async ({ page }) => {
  await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea' });
  await nuovaPartita(page);
  for (let i = 0; i < 5; i++) await giocaUnPasso(page);
  const prima = await stato(page);
  // la copia si scrive anche quando la pagina si nasconde (telefono bloccato, scheda chiusa)
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect.poll(() => page.evaluate(() => !!localStorage.getItem('sdrogopoli-ripresa'))).toBe(true);
  await page.evaluate(() => localStorage.removeItem('sdrogopoli-partita'));
  await page.reload();
  const riprendi = page.locator('[data-resume]');
  await expect(riprendi).toBeVisible();
  await expect(page.locator('.resume-meta')).toContainText(String(prima.round));
  await riprendi.click();
  await expect(page.locator('.game')).toBeVisible();
  expect((await stato(page)).round).toBeGreaterThanOrEqual(prima.round);
});

test('il profilo passa a un altro dispositivo dopo le conferme e l\'anteprima', async ({ context }) => {
  const a = await context.newPage();
  await a.addInitScript(() => {
    if (sessionStorage.getItem('e2e')) return;
    sessionStorage.setItem('e2e', '1');
    localStorage.clear();
    localStorage.setItem('sdrogopoli-tutorial', '{"on":false}');
  });
  await a.goto('./?rete=locale');
  await a.locator('#setup-form').waitFor();
  // un profilo con qualche partita sul primo dispositivo
  await a.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('sdrogopoli-profilo') ?? '{}');
    localStorage.setItem('sdrogopoli-profilo', JSON.stringify({ ...p, profile: { ...(p.profile ?? {}), games: 7, wins: 3 } }));
  });
  await a.reload();
  await a.click('[data-cover=career]');
  await a.click('[data-profile-transfer]');
  const dialog = a.locator('.transfer-dialog');
  await expect(dialog.locator('.transfer-qr svg')).toBeVisible();
  const link = await dialog.getAttribute('data-transfer-link');
  expect(link).toContain('#trasferisci=');

  // il secondo "dispositivo" è un'altra scheda dello stesso browser (?rete=locale): ha la memoria in
  // comune, quindi prima di aprire il link il profilo si toglie, come su un telefono nuovo
  const b = await context.newPage();
  await b.addInitScript(() => localStorage.removeItem('sdrogopoli-profilo'));
  // il link porta con sé ?rete=locale perché viene dalla pagina di chi manda
  await b.goto(link!);
  const other = b.locator('.transfer-dialog');
  await expect(other.locator('[data-transfer-ok]')).toBeVisible({ timeout: 15_000 });
  await expect(dialog.locator('[data-transfer-ok]')).toBeVisible();
  await dialog.locator('[data-transfer-ok]').click();
  await other.locator('[data-transfer-ok]').click();
  // anteprima: arrivano 7 partite; si conferma di nuovo e il profilo è sull'altro dispositivo
  await expect(other.locator('[data-transfer-status]')).toContainText('7');
  await other.locator('[data-transfer-ok]').click();
  await expect(other.locator('[data-transfer-status]')).toContainText('Fatto');
  await expect(dialog.locator('[data-transfer-status]')).toContainText('Fatto');
  expect(await b.evaluate(() => JSON.parse(localStorage.getItem('sdrogopoli-profilo') ?? '{}').profile?.games)).toBe(7);
});
