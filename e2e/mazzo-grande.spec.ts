// Mazzo grande (A5): le sue carte arrivano in un pezzo caricato a parte. La partita deve partire,
// mostrare il testo di una carta nuova nella lingua scelta e riaprirsi dopo aver ricaricato la pagina.
import { expect, test } from '@playwright/test';
import { apri, nuovaPartita } from './aiuti';

for (const [lang, frase] of [['it', 'biglietto del tram'], ['en', 'tram']] as const) {
  test(`il Mazzo grande parte e si riapre dopo il ricaricamento (${lang})`, async ({ page }) => {
    const errori: string[] = [];
    page.on('pageerror', (e) => errori.push(e.message));
    await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea', 'sdrogopoli-impostazioni': JSON.stringify({ lang }) });
    await page.evaluate(() => {
      const box = document.querySelector<HTMLInputElement>('input[name=bigDeck]')!;
      box.checked = true;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await nuovaPartita(page);
    const carte = () => page.evaluate(() => (JSON.parse(localStorage.getItem('sdrogopoli-partita')!).state.decks.sorte as string[]).filter((id) => id.startsWith('big-')).length);
    expect(await carte()).toBe(8);

    // si mette la partita salvata davanti a una carta a scelta nuova e si ricarica
    await page.evaluate(() => {
      const file = JSON.parse(localStorage.getItem('sdrogopoli-partita')!);
      Object.assign(file.state, { phase: 'cardChoice', pendingCard: 'big-sorte-01' });
      file.initial = structuredClone(file.state);
      file.actions = [];
      sessionStorage.setItem('carta', JSON.stringify(file));
    });
    await page.addInitScript(() => {
      const file = sessionStorage.getItem('carta');
      if (file) localStorage.setItem('sdrogopoli-partita', file);
    });
    await page.reload();
    await page.locator('[data-resume]').click();
    await expect(page.locator('.game')).toContainText(frase);
    await page.locator('[data-action=chooseCard]').nth(1).click();
    expect(errori).toEqual([]);
  });
}
