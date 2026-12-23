import { expect, test } from '@playwright/test';
import { apri, nuovaPartita } from './aiuti';

for (const locale of ['it-IT', 'en-US', 'es-ES']) {
  test.describe(locale, () => {
    test.use({ locale });
    for (const city of ['lago', 'alpi', 'venti']) {
      test(`stampa di ${city} · nomi interi e scheda accessibile`, async ({ page }) => {
        await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-tabellone': city });
        await nuovaPartita(page);
        await page.evaluate(() => document.fonts.ready);
        const names = page.locator('.board .space .name');
        await expect(names).toHaveCount(40);
        for (const [width, height] of [[360, 800], [800, 360], [1280, 800]]) {
          await page.setViewportSize({ width, height });
          // Sul telefono in piedi i nomi sarebbero alti 6 px: si leggono toccando la casella o ingrandendo
          // il tabellone (paperView.ts mette data-zoom). Qui si guarda che da vicino ci stiano interi.
          await expect(names.nth(1)).toBeVisible({ visible: width > 600 });
          await page.locator('.board').first().evaluate((el, on) => el.toggleAttribute('data-zoom', on), width <= 600);
          await expect(names.nth(1)).toBeVisible();
          const bad = await names.evaluateAll(labels => labels.flatMap(label => {
            const tile = label.closest('button')!;
            const bounds = tile.getBoundingClientRect();
            const r = label.getBoundingClientRect();
            const title = label.getAttribute('title');
            const fits = r.left >= bounds.left - 1 && r.right <= bounds.right + 1 &&
              r.top >= bounds.top - 1 && r.bottom <= bounds.bottom + 1 &&
              label.scrollHeight <= label.clientHeight + 1;
            return fits && title && tile.getAttribute('aria-label')?.includes(title)
              ? [] : [tile.dataset.space + ' ' + label.textContent];
          }));
          expect(bad, String(width)).toEqual([]);
        }
        const first = names.nth(1);
        const title = await first.getAttribute('title');
        await first.click();
        await expect(page.locator('.space-card')).toHaveAccessibleName(title!);
      });
    }
  });
}

test('zoom 2D con due dita, trascinamento e ritorno alla vista intera', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await apri(page, { 'sdrogopoli-vista': '2d' });
  await nuovaPartita(page);
  const board = page.locator('.game2d .stage > .board');
  const box = (await board.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...offsets: number[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: offsets.map((dx, id) => ({ id, x: x + dx, y })) });
  await touch('touchStart', -40, 40);
  await touch('touchMove', -80, 80);
  await touch('touchEnd');
  await expect.poll(async () => (await board.boundingBox())!.width).toBeGreaterThan(box.width * 1.8);
  const left = (await board.boundingBox())!.x;
  await touch('touchStart', 0);
  await touch('touchMove', 60);
  await touch('touchEnd');
  await expect.poll(async () => (await board.boundingBox())!.x).toBeGreaterThan(left + 30);
  await expect(page.locator('.space-card')).toHaveCount(0);
  await page.locator('.paper-reset').click();
  await expect(board).toHaveCSS('transform', 'none');
  await page.keyboard.press('+');
  await expect(page.locator('.paper-reset')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('0');
  await expect(board).toHaveCSS('transform', 'none');
});

test('il lancio sposta la pedina 2D e la lascia nella casella finale', async ({ page }) => {
  await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'lenta' });
  await nuovaPartita(page);
  const pawn = page.locator('.board [data-pawn="0"]');
  await expect(pawn).toBeVisible();
  await page.evaluate(() => {
    const root = document.querySelector('.game2d')!.parentElement!;
    const observer = new MutationObserver(() => {
      const tile = root.querySelector('.landing [data-pawn="0"]');
      if (tile?.getAnimations().some(animation => animation.playState === 'running')) {
        root.setAttribute('data-moving', 'yes');
        observer.disconnect();
      }
    });
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.locator('.actions [data-action=roll]').first().click();
  await expect(page.locator('#app')).toHaveAttribute('data-moving', 'yes');
  // A velocità lenta il ritardo dei dadi più il percorso può superare 5 s.
  // Aspetta la durata della traslazione effettiva, con un limite per animazioni bloccate.
  const remaining = await pawn.evaluate(el => Math.max(0, ...el.getAnimations().map(a =>
    a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some(k => k.translate)
      ? Number(a.effect.getComputedTiming().endTime) - Number(a.currentTime) : 0)));
  await expect(page.locator('.landing')).toHaveCount(0, {timeout: 5000 + Math.min(remaining, 20000)});
  await expect(pawn).toBeVisible();
});

test('la barra dei comandi lascia libera la fila inferiore di caselle', async ({ page }) => {
  await apri(page, { 'sdrogopoli-vista': '2d' });
  await nuovaPartita(page);
  for (const [width, height] of [[1024, 640], [1280, 720], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const bar = page.locator('.game2d .view-buttons.overlay');
    await expect(bar).toBeVisible();
    const board = await page.locator('.game2d .board').boundingBox();
    const controls = await bar.boundingBox();
    expect(board!.y + board!.height).toBeLessThanOrEqual(controls!.y);
  }
});
