import { expect, test } from '@playwright/test';
import { apri, giocaUnPasso, nuovaPartita, stato } from './aiuti';

test('recupero errori (B2): un errore imprevisto in partita si riprende senza perdere i progressi', async ({ page }) => {
  // Il test provoca apposta un errore non gestito nella pagina per verificare la schermata di recupero.
  await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea' });
  await nuovaPartita(page);
  await giocaUnPasso(page);
  await expect.poll(async () => (await stato(page))?.round ?? 0).toBeGreaterThanOrEqual(1);
  const prima = await stato(page);
  expect(prima).not.toBeNull();

  // Simula una promessa rifiutata non gestita durante la partita.
  await page.evaluate(() => {
    void Promise.reject(new Error('Guasto simulato durante il turno'));
  });

  const dialog = page.locator('dialog.crash-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-crash-action=resume]')).toBeVisible();
  await expect(dialog.locator('[data-crash-action=home]')).toBeVisible();
  const reportHref = await dialog.locator('[data-crash-action=report]').getAttribute('href');
  expect(reportHref).toContain('https://github.com/matteo-canna/Gioco_Folle/issues/new?');
  expect(new URL(reportHref ?? '').searchParams.get('body')).toContain('Guasto simulato durante il turno');

  // Riprende dall'ultimo salvataggio: la finestra si chiude e la partita è intatta.
  await dialog.locator('[data-crash-action=resume]').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.game')).toBeVisible();
  const dopo = await stato(page);
  expect(dopo?.round).toBe(prima?.round);
  expect(dopo?.phase).toBe(prima?.phase);
});

test('recupero errori (B2): "Torna all\'inizio" lascia la partita da continuare, la rete assente non ferma il gioco', async ({ page }) => {
  await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea' });
  await nuovaPartita(page);
  await giocaUnPasso(page);
  await page.evaluate(() => void Promise.reject(new TypeError('Failed to fetch')));
  await page.waitForTimeout(500);
  await expect(page.locator('dialog.crash-dialog')).toHaveCount(0);

  await page.evaluate(() => void Promise.reject(new Error('Guasto simulato')));
  await page.locator('dialog.crash-dialog [data-crash-action=home]').click();
  await expect(page.locator('.resume-players')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('sdrogopoli-partita'))).not.toBeNull();
});
