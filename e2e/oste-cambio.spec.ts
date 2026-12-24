// Cambio d'oste (ciclo 5, B1) nel browser: chi ha creato il tavolo chiude la pagina.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// la prima installazione del service worker ricarica la pagina: qui cadrebbe a metà del cambio d'oste
test.use({ serviceWorkers: 'block' });

async function tavolo(context: BrowserContext, ospiti: string[]): Promise<{ oste: Page; altri: Page[]; code: string; errori: string[] }> {
  await context.addInitScript(() => {
    if (sessionStorage.getItem('e2e')) return;
    sessionStorage.setItem('e2e', '1');
    localStorage.setItem('sdrogopoli-tutorial', '{"on":false}');
    localStorage.setItem('sdrogopoli-vista', '2d');
    localStorage.setItem('sdrogopoli-velocita', 'istantanea');
  });
  const errori: string[] = [];
  const apri = async (hash = '') => {
    const p = await context.newPage();
    p.on('pageerror', (e) => errori.push(e.message));
    await p.goto(`./?rete=locale${hash}`);
    return p;
  };
  const oste = await apri();
  await oste.click('[data-online-create]');
  const code = (await oste.locator('[data-table-code]').textContent())!.trim();
  const altri: Page[] = [];
  for (const nome of ospiti) {
    const p = await apri(`#tavolo=${code}`);
    await p.locator('[data-ready]').waitFor();
    await p.fill('[data-lobby-name]', nome);
    await p.locator('[data-lobby-name]').blur();
    await p.click('[data-ready]');
    altri.push(p);
  }
  await expect(oste.locator('[data-lobby-start]')).toBeEnabled();
  await oste.click('[data-lobby-start]');
  for (const p of [oste, ...altri]) await expect(p.locator('.game')).toBeVisible();
  return { oste, altri, code, errori };
}

test('l\'oste chiude la pagina: un ospite prende la guida e l\'oste che torna rientra come ospite', async ({ context }) => {
  const { oste, altri: [bea, ciro], code, errori } = await tavolo(context, ['Bea', 'Ciro']);
  await oste.goto('./licenze.txt');
  await bea.locator('[data-action=takeHost]').click();
  // Bea tiene il tavolo, Ciro la segue: spariscono i pulsanti dell'attesa
  await expect(bea.locator('.saved')).toContainText(code);
  await expect(bea.locator('[data-action=takeHost]')).toHaveCount(0);
  await expect(ciro.locator('[data-action=detachLocal]')).toHaveCount(0);
  await expect.poll(() => bea.evaluate(() => JSON.parse(sessionStorage.getItem('sdrogopoli-tavolo-oste') ?? '{}').snap?.epoch)).toBe(1);

  // chi aveva creato il tavolo torna: scopre che la partita è andata avanti e si siede come ospite
  await oste.goto('./?rete=locale');
  await expect(oste.locator('.game')).toBeVisible();
  await expect.poll(() => oste.evaluate(() => sessionStorage.getItem('sdrogopoli-tavolo-oste'))).toBeNull();
  await expect.poll(() => bea.evaluate(() => JSON.parse(sessionStorage.getItem('sdrogopoli-tavolo-oste')!).snap.keys.map((k: [string, number]) => k[1]).sort().join())).toBe('0,2');
  expect(errori).toEqual([]);
});

test('sul telefono, da soli: salva e continua contro i computer senza perdere la partita che c\'era', async ({ context }) => {
  const { oste, altri: [bea] } = await tavolo(context, ['Bea']);
  await bea.setViewportSize({ width: 390, height: 844 });
  // su questo dispositivo c'era già una partita, su un altro tabellone
  await oste.evaluate(() => {
    const { snap } = JSON.parse(sessionStorage.getItem('sdrogopoli-tavolo-oste')!);
    const state = structuredClone(snap.state);
    state.players[0].name = 'Partita vecchia';
    localStorage.setItem('sdrogopoli-partita', JSON.stringify({ version: 2, initial: state, actions: [], state, board: 'alpi' }));
  });
  await oste.goto('./licenze.txt');
  await expect(bea.locator('[data-action=takeHost]')).toHaveCount(0);
  await bea.locator('[data-action=detachLocal]').click();
  await expect(bea.locator('[data-action=detachLocal]')).toHaveCount(0);
  await expect(bea.locator('.game')).toBeVisible();
  const dati = await bea.evaluate(() => ({
    ora: JSON.parse(localStorage.getItem('sdrogopoli-partita')!),
    salvate: localStorage.getItem('sdrogopoli-salvataggi') ?? JSON.stringify(Object.entries(localStorage)),
  }));
  expect(dati.ora.board).toBe('lago');
  expect(dati.ora.state.players.map((p: { isBot: boolean }) => p.isBot).slice(0, 2)).toEqual([true, false]);
  expect(dati.salvate).toContain('Partita vecchia');
});
