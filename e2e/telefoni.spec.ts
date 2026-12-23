// Telefoni come telecomandi: nella schermata iniziale si apre il QR, un "telefono" (un'altra scheda
// dello stesso browser, con ?rete=locale) sceglie nome e personaggio, prende un posto e gioca il suo turno.
import { expect, test } from '@playwright/test';
import { giocaUnPasso } from './aiuti';

test('un telefono si siede col QR e gioca il suo turno, lo schermo gioca gli altri', async ({ context }) => {
  await context.addInitScript(() => {
    if (sessionStorage.getItem('e2e')) return;
    sessionStorage.setItem('e2e', '1');
    localStorage.setItem('sdrogopoli-tutorial', '{"on":false}');
    localStorage.setItem('sdrogopoli-vista', '2d');
    localStorage.setItem('sdrogopoli-velocita', 'istantanea');
  });
  const errori: string[] = [];
  const schermo = await context.newPage();
  schermo.on('pageerror', (e) => errori.push(`schermo: ${e.message}`));
  await schermo.goto('./?rete=locale');
  await schermo.click('[data-phone-show]');
  const code = (await schermo.locator('[data-phone-code]').textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  await expect(schermo.locator('.phone-qr-code svg')).toBeVisible();
  await expect(schermo.locator('.phone-qr-code')).toHaveAttribute('href', new RegExp(`#tavolo=${code}$`));

  const telefono = await context.newPage();
  telefono.on('pageerror', (e) => errori.push(`telefono: ${e.message}`));
  await telefono.setViewportSize({ width: 390, height: 844 });
  await telefono.goto(`./?rete=locale#tavolo=${code}`);
  await telefono.locator('[data-ready]').waitFor();
  await telefono.fill('[data-lobby-name]', 'Bea');
  await telefono.locator('[data-lobby-name]').blur();
  // il telefono prende la prima riga vuota della schermata iniziale
  await expect(schermo.locator('input[name=p2]')).toHaveValue('Bea');
  await expect(schermo.locator('.setup-row[data-phone] .phone-badge')).toBeVisible();
  await expect(schermo.locator('.phone-qr-list')).toContainText('Bea');

  await schermo.fill('input[name=p0]', 'Ada');
  const presentazione=schermo.evaluate(()=>new Promise<string[]>(resolve=>{
    const observer=new MutationObserver(()=>{
      const rows=document.querySelectorAll('.match-load .ml-seat');
      if(!rows.length)return;
      observer.disconnect();
      resolve([...rows].filter(row=>row.querySelector('svg')).map(row=>row.textContent??''));
    });
    observer.observe(document.body,{childList:true});
  }));
  await schermo.click('#setup-form button[type=submit]');
  expect(await presentazione).toEqual(['Bea']);
  await expect(schermo.locator('.game')).toBeVisible();
  await expect(telefono.locator('.game')).toBeVisible();
  await expect(schermo.locator('.saved')).toContainText(code);
  await expect(schermo.locator('[data-outlook]')).toHaveCount(0);
  // sul telefono le previsioni stanno nella sezione Giocatori
  await telefono.locator('.ph-tabs [data-tab=players]').click();
  await expect(telefono.locator('[data-outlook]')).toHaveCount(1);
  await expect(telefono.locator('[data-outlook]')).toHaveAttribute('data-outlook', '2');
  await telefono.locator('.ph-tabs [data-tab=table]').click();
  await expect(schermo.locator('.phone-qr')).toHaveCount(0);

  // si gioca finché non tocca a Bea: lo schermo la aspetta, il telefono ha i pulsanti
  await expect
    .poll(
      async () => {
        if (await telefono.locator('.actions:not(.waiting) button.primary').count()) return true;
        await giocaUnPasso(schermo);
        return false;
      },
      { timeout: 60_000, intervals: [100] },
    )
    .toBe(true);
  await expect(schermo.locator('.actions.waiting')).toContainText('Bea dal telefono');
  await giocaUnPasso(telefono);
  // la mossa del telefono arriva allo schermo: si va avanti per qualche turno senza errori
  await expect
    .poll(
      async () => {
        await giocaUnPasso(schermo);
        await giocaUnPasso(telefono);
        return (await schermo.locator('.players-list').textContent())?.includes('Bea') && (await schermo.locator('.log li, .news li').count()) > 6;
      },
      { timeout: 60_000, intervals: [100] },
    )
    .toBe(true);
  // il QR si può riaprire durante la partita
  await schermo.click('[data-action=phonesQr]');
  const qr = schermo.locator('.phone-qr.in-game .phone-qr-code');
  await expect(qr.locator('svg')).toBeVisible();
  await expect(qr).toHaveAttribute('href', new RegExp(`#tavolo=${code}$`));
  expect(errori).toEqual([]);
});

test('due telefoni distinti entrano dallo stesso QR e ricevono comandi personali', async ({ context }) => {
  await context.addInitScript(() => {
    if (sessionStorage.getItem('e2e')) return;
    sessionStorage.setItem('e2e', '1');
    localStorage.setItem('sdrogopoli-tutorial', '{"on":false}');
    localStorage.setItem('sdrogopoli-vista', '2d');
    localStorage.setItem('sdrogopoli-velocita', 'istantanea');
  });
  const errori: string[] = [];
  const schermo = await context.newPage();
  schermo.on('pageerror', (e) => errori.push(`schermo: ${e.message}`));
  await schermo.goto('./?rete=locale');
  await schermo.click('[data-phone-show]');
  const code = (await schermo.locator('[data-phone-code]').textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  await expect(schermo.locator('.phone-qr-code svg')).toBeVisible();
  await expect(schermo.locator('.phone-qr-code')).toHaveAttribute('href', new RegExp(`#tavolo=${code}$`));

  const telefono = await context.newPage();
  telefono.on('pageerror', (e) => errori.push(`telefono: ${e.message}`));
  await telefono.setViewportSize({ width: 390, height: 844 });
  await telefono.goto(`./?rete=locale#tavolo=${code}`);
  await telefono.locator('[data-ready]').waitFor();
  await telefono.fill('[data-lobby-name]', 'Bea');
  await telefono.locator('[data-lobby-name]').blur();
  // il telefono prende la prima riga vuota della schermata iniziale
  await expect(schermo.locator('input[name=p2]')).toHaveValue('Bea');
  await expect(schermo.locator('.setup-row[data-phone] .phone-badge')).toBeVisible();
  await expect(schermo.locator('.phone-qr-list')).toContainText('Bea');

  const altro = await context.newPage();
  await altro.setViewportSize({width:360,height:800});
  await altro.goto(`./?rete=locale#tavolo=${code}`);
  await altro.locator('[data-ready]').waitFor();
  await altro.fill('[data-lobby-name]', 'Leo');
  await altro.locator('[data-lobby-name]').blur();
  await expect(schermo.locator('input[name=p3]')).toHaveValue('Leo');
  await schermo.click('#setup-form button[type=submit]');
  for (const p of [telefono, altro]) await p.locator('.ph-tabs [data-tab=players]').click();
  await expect(telefono.locator('[data-outlook]')).toHaveAttribute('data-outlook','2');
  await expect(altro.locator('[data-outlook]')).toHaveAttribute('data-outlook','3');
  expect(errori).toEqual([]);
});
