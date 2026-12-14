// Traguardi: a fine partita si sbloccano, si vedono nel riepilogo e restano nella schermata iniziale.
import { expect, test } from '@playwright/test';
import { apri, giocaUnPasso, nuovaPartita, stato } from './aiuti';

test('i traguardi si sbloccano a fine partita e restano', async ({ page }, info) => {
  test.skip(info.project.name === 'telefono', 'basta il computer');
  const errori: string[] = [];
  page.on('pageerror', (e) => errori.push(e.message));
  await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea' });
  // nella schermata iniziale i traguardi sono tutti da raggiungere
  await expect(page.locator('.goals > summary')).toContainText('0 su 40');
  // tipo di partita "Breve": 15 giri e poi vince chi ha il patrimonio più alto
  await page.check('input[name=preset][value=breve]');
  await nuovaPartita(page);
  await expect
    .poll(
      async () => {
        await giocaUnPasso(page);
        return (await stato(page)).phase === 'gameOver';
      },
      { timeout: 200_000, intervals: [100] },
    )
    .toBe(true);
  // dal riepilogo si rivede la partita
  await page.click('[data-action=replay]');
  const finestra = page.locator('.replay-dialog');
  await expect(finestra.locator('.board')).toBeVisible();
  await expect(finestra.locator('.replay-step')).toContainText('Mossa');
  await finestra.locator('[data-replay=forward]').click();
  await finestra.locator('[data-replay=close]').click();
  await expect(finestra).toHaveCount(0);

  // il riepilogo sta in una schermata a tutto schermo che si può chiudere e riaprire
  await expect(page.locator('.final-screen')).toBeVisible();
  await page.click('[data-action=finalHide]');
  await expect(page.locator('.final-screen')).toHaveCount(0);
  await page.click('[data-action=finalShow]');
  await expect(page.locator('.final-screen')).toBeVisible();

  // il riepilogo mostra i traguardi appena raggiunti
  await expect(page.locator('.new-goals li').first()).toBeVisible();
  const sbloccati = await page.evaluate(() => JSON.parse(localStorage.getItem('sdrogopoli-profilo') ?? '{}'));
  expect(sbloccati.unlocked).toContain('prima-partita');
  expect(sbloccati.profile.games).toBe(1);

  // Un replay deve poter essere riaperto anche dopo il ripristino, senza nuovi premi.
  for(let i=0;i<10;i++){
    await page.reload();
    await page.click('[data-resume]',{timeout:10000});
    await page.click('[data-action=replay]',{timeout:10000});
    await finestra.locator('.chapters summary').click({timeout:10000});
    if (i===0) {
      const tools=finestra.locator('.chapters');
      await expect(tools.locator('.replay-trend polyline')).toHaveCount(2);
      await tools.locator('select').nth(3).selectOption({index:1});
      await expect(tools.locator('.replay-trend')).toContainText('Patrimonio');
      await tools.locator('select').nth(2).selectOption({index:1});
      await expect(tools.locator('.replay-trend')).toContainText('Contanti');
    }
    await finestra.locator('.chapters div button:not([data-side])').first().click({timeout:10000});
    await finestra.locator('[data-replay=close]').click();
    await expect(finestra).toHaveCount(0);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sdrogopoli-profilo')!).profile.games)).toBe(1);
  }

  // tornando alla schermata iniziale il conto è aggiornato e il titolo si può scegliere
  await page.reload();
  await expect(page.locator('.goals > summary')).not.toContainText('0 su 40');
  await page.click('[data-tab=friends]');
  await page.locator('.goals > summary').click();
  await page.selectOption('.goals [data-title]', 'prima-partita');
  await page.reload();
  await page.click('[data-tab=friends]');
  await page.locator('.goals > summary').click();
  await expect(page.locator('.goals [data-title]')).toHaveValue('prima-partita');

  // il profilo si esporta in un file e si reimporta sommandosi a quello che c'è
  const scarico = page.waitForEvent('download');
  await page.click('[data-profile-export]');
  const file = await (await scarico).path();
  await page.setInputFiles('[data-profile-import]', file);
  await expect(page.locator('[data-profile-msg]')).toContainText('Profilo importato');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sdrogopoli-profilo') ?? '{}').profile.games)).toBe(2);
  expect(errori).toEqual([]);
});
