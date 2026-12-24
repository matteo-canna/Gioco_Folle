// Le scelte del controllo del 24 dicembre: preparazione corta sul telefono, durate, scelte chiare.
import { expect, test } from '@playwright/test';
import { apri } from './aiuti';

test('sul telefono le sezioni in fondo partono chiuse e il QR sta sotto "Chi gioca?"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await apri(page);
  await expect(page.locator('.setup-steps > .step:first-of-type + .phone-qr.open')).toBeVisible();
  await expect(page.locator('.setup-tabs [role=tabpanel]:visible')).toHaveCount(0);
  await page.click('[data-tab=modes]');
  await expect(page.locator('#panel-modes')).toBeVisible();
  await page.click('[data-tab=modes]');
  await expect(page.locator('#panel-modes')).toBeHidden();
  // allargando la finestra la scheda torna di lato
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('.setup-steps > .phone-qr')).toHaveCount(0);
  await expect(page.locator('.phone-qr.open')).toBeVisible();
});

test('la durata accanto ai nomi segue i giocatori e la serata scelta', async ({ page }) => {
  await apri(page);
  const minuti = (id: string) => page.locator(`[data-minutes=${id}]`);
  await expect(minuti('classica')).toHaveText(/^circa \d+ min$/);
  const prima = await minuti('classica').textContent();
  await page.fill('input[name=p2]', 'Carla');
  await page.fill('input[name=p3]', 'Dario');
  await expect(minuti('classica')).not.toHaveText(prima!);
  await page.locator('label.preset', { hasText: 'Serata' }).click();
  await page.locator('select[name=evening]').selectOption({ index: 0 });
  const scelta = await page.locator('select[name=evening]').inputValue();
  await expect(minuti('serata')).toHaveText(`circa ${scelta} min`);
});
