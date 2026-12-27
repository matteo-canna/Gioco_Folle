// Sul telefono: il pulsante principale si vede tutto e i controlli sono alti almeno 44 px.
import { expect, test } from '@playwright/test';
import { apri, nuovaPartita } from './aiuti';
import { loadFixture } from './stati';

for (const vista of ['2d', '3d']) {
  test(`controlli comodi da toccare, vista ${vista}`, async ({ page }) => {
    await apri(page, { 'sdrogopoli-vista': vista, 'sdrogopoli-velocita': 'istantanea' });
    await nuovaPartita(page);
    const principale = page.locator('.actions button.primary').first();
    await expect(principale).toBeInViewport({ ratio: 1 });
    const piccoli = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('button, a, input, select, summary')]
        // le caselle del tabellone 2D si raggiungono anche dalle schede dei giocatori
        .filter((el) => el.offsetParent !== null && !el.classList.contains('space'))
        .map((el) => ({ el: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40), r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44))
        .map(({ el, r }) => `${el} ${Math.round(r.width)}×${Math.round(r.height)}`),
    );
    expect(piccoli).toEqual([]);
  });
}

test('la scelta della pedina si apre sopra la pagina ed è comoda da toccare', async ({ page }) => {
  await apri(page, { 'sdrogopoli-vista': '2d' });
  // il pulsante per iniziare è sempre a portata, in fondo allo schermo
  await expect(page.locator('#setup-form button[type=submit]')).toBeInViewport({ ratio: 1 });
  await page.click('[data-look="0"]');
  const finestra = page.locator('.look-dialog');
  await expect(finestra).toBeVisible();
  await expect(finestra.locator('[data-look-done]')).toBeInViewport({ ratio: 1 });
  // una pedina in fondo all'elenco, scelta toccando la tessera
  await finestra.locator('[data-character=giardiniere]').click();
  await expect(finestra.locator('[data-character=giardiniere]')).toHaveAttribute('aria-checked', 'true');
  const piccoli = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.look-dialog button')]
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ el: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30), r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width < 44 || r.height < 44)
      .map(({ el, r }) => `${el} ${Math.round(r.width)}×${Math.round(r.height)}`),
  );
  expect(piccoli).toEqual([]);
  await finestra.locator('[data-look-done]').click();
  await expect(finestra).toBeHidden();
  // il posto mostra la pedina nuova e il focus torna lì
  await expect(page.locator('[data-look="0"] img')).toHaveAttribute('src', /pedine\/giardiniere\.webp$/);
  await expect(page.locator('[data-look="0"]')).toBeFocused();
});

// Nelle decisioni (asta, scambio, carta, debito) i pulsanti restano sullo schermo: scorre solo il riquadro
// dei dettagli, e il tabellone non si riduce a una striscia.
for (const nome of ['asta', 'scambio-aperto', 'carta', 'debito']) {
  test(`decisione "${nome}": pulsanti visibili senza scorrere`, async ({ page }) => {
    await loadFixture(page, nome, { prefs: { 'sdrogopoli-vista': '2d', 'sdrogopoli-tutorial': '{"on":false}' } });
    const pass = page.locator('.handoff [data-action=handoff]');
    if (await pass.isVisible().catch(() => false)) await pass.click();
    const pulsanti = page.locator('.ph-acts > button');
    await expect(pulsanti.first()).toBeVisible();
    for (const b of await pulsanti.all()) await expect(b).toBeInViewport({ ratio: 1 });
    const lato = await page.locator('.stage > .board').evaluate((el) => el.getBoundingClientRect().width);
    expect(lato).toBeGreaterThan(250);
  });
}

test('sul telefono il consiglio del banchiere è un pulsante in alto e si apre', async ({ page }) => {
  await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea' });
  await nuovaPartita(page);
  const icona = page.locator('.ph-chips [data-action=advice]');
  await expect(icona).toBeVisible();
  await icona.click();
  await expect(page.locator('.ph-panel .advice')).toBeVisible();
});

// Cantiere: con un quartiere completo il pulsante "Costruisci" è nel riquadro della mossa e porta a
// "Le mie vie", dove una casa su tutte le vie costa un tocco. Indietro chiude la sezione, poi avvisa.
test('costruire da "Le mie vie" e tasto Indietro', async ({ page }) => {
  const prefs = { 'sdrogopoli-vista': '2d', 'sdrogopoli-tutorial': '{"on":false}', 'sdrogopoli-velocita': 'istantanea' };
  await loadFixture(page, 'costruzione', { prefs });
  const costruisci = page.locator('.ph-acts [data-action=openBuild]');
  await expect(costruisci).toBeInViewport({ ratio: 1 });
  await costruisci.click();
  const foglio = page.locator('.ph-sheet[data-tab=mine]');
  await expect(foglio).toBeVisible();
  const case_ = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('sdrogopoli-partita')!).state.ownership as Record<string, { houses: number }>).reduce((n, o) => n + o.houses, 0));
  const prima = await case_();
  await foglio.locator('[data-action=buildGroup]').first().click();
  await expect.poll(case_).toBeGreaterThan(prima + 1);
  // Indietro chiude la sezione senza lasciare la partita
  await page.goBack();
  await expect(page.locator('.ph-sheet')).toBeHidden();
  await expect(page.locator('.game')).toBeVisible();
  // a finestre chiuse il primo Indietro avvisa soltanto
  await page.goBack();
  await expect(page.locator('#back-toast')).toContainText('Indietro');
  await expect(page.locator('.game')).toBeVisible();
});

test('nello scambio il pulsante per proporre resta sullo schermo', async ({ page }) => {
  await loadFixture(page, 'costruzione', { prefs: { 'sdrogopoli-vista': '2d', 'sdrogopoli-tutorial': '{"on":false}' } });
  await page.locator('.ph-tabs [data-tab=trade]').click();
  await expect(page.locator('#trade-form button[type=submit]')).toBeInViewport({ ratio: 1 });
});

test('"Chiedi" su una via che manca prepara lo scambio con chi ce l’ha', async ({ page }) => {
  await loadFixture(page, 'costruzione', { prefs: { 'sdrogopoli-vista': '2d', 'sdrogopoli-tutorial': '{"on":false}' } });
  await page.locator('.ph-tabs [data-tab=mine]').click();
  await page.locator('.ph-group .missing [data-action=openTrade]').first().click();
  await expect(page.locator('.ph-sheet[data-tab=trade]')).toBeVisible();
  await expect(page.locator('#trade-form .ph-side.get input:checked')).toHaveCount(1);
});

// Le notizie della partita si vedono sempre: l'ultima sopra il riquadro della mossa, tutte con un tocco.
test('ultima mossa sempre in vista e sezioni a portata di pollice', async ({ page }) => {
  await loadFixture(page, 'costruzione', { prefs: { 'sdrogopoli-vista': '2d', 'sdrogopoli-tutorial': '{"on":false}' } });
  await expect(page.locator('.ph-news')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.ph-news')).toContainText('scambio');
  const righe = page.locator('.ph-log li');
  await page.locator('.ph-news').click();
  expect(await righe.count()).toBeGreaterThan(5);
  for (const tab of ['mine', 'trade', 'players', 'menu']) {
    await page.locator(`.ph-tabs [data-tab=${tab}]`).click();
    await expect(page.locator(`.ph-sheet[data-tab=${tab}]`)).toBeVisible();
    // niente esce dai lati e tutto si tocca bene
    const problemi = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.ph-sheet :is(button, summary, select, input:not([type=radio], [type=checkbox])), .ph-sheet label:has(input)')]
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ el: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40), r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && (r.height < 43.5 || r.left < -1 || r.right > innerWidth + 1))
        .map(({ el, r }) => `${el} ${Math.round(r.left)}-${Math.round(r.right)} alto ${Math.round(r.height)}`),
    );
    expect(problemi, tab).toEqual([]);
  }
  // toccando di nuovo la sezione aperta si torna al tavolo
  await page.locator('.ph-tabs [data-tab=menu]').click();
  await expect(page.locator('.ph-sheet')).toBeHidden();
});

test('entrando dal QR si sceglie nome e pedina in una sola schermata', async ({ context, page }) => {
  await context.addInitScript(() => localStorage.setItem('sdrogopoli-tutorial', '{"on":false}'));
  const schermo = await context.newPage();
  await schermo.goto('./?rete=locale');
  const code = (await schermo.locator('[data-phone-code]').textContent())!.trim();
  await page.goto(`./?rete=locale#tavolo=${code}`);
  const pronto = page.locator('[data-ready]');
  await expect(pronto).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-lobby-name]')).toBeInViewport({ ratio: 1 });
  // la tastiera non copre la pagina appena si entra
  await expect(page.locator('[data-lobby-name]')).not.toBeFocused();
  await page.fill('[data-lobby-name]', 'Bea');
  await page.click('[data-lobby-character=pilota]');
  await expect(page.locator('[data-lobby-character=pilota]')).toHaveAttribute('aria-checked', 'true');

  // un secondo telefono vede la pedina già presa
  const altro = await context.newPage();
  await altro.goto(`./?rete=locale#tavolo=${code}`);
  await expect(altro.locator('[data-lobby-character=pilota]')).toBeDisabled();
  await expect(altro.locator('[data-lobby-character=pilota]')).toHaveAttribute('aria-label', /già presa da Bea/);

  await pronto.click();
  await expect(page.locator('[data-join-title]')).toHaveText('Tutto a posto, Bea!');
  await expect(page.locator('.join-pieces')).toBeHidden();
  await expect(altro.locator('[data-lobby-members]')).toContainText('pronto');
  await pronto.click();
  await expect(page.locator('.join-pieces')).toBeVisible();
});

test('il pulsante dei telefoni in alto porta alla scheda del QR, che è già aperta', async ({ page }) => {
  await apri(page);
  const qr = page.locator('.phone-qr.open .phone-qr-code');
  await expect(qr).toBeVisible();
  await expect(qr).not.toBeInViewport();
  // un tocco altrove non la chiude
  await page.locator('input[name=p0]').tap();
  await page.locator('[data-cover=phone]').click();
  await expect(qr).toBeInViewport({ ratio: 1 });
});
