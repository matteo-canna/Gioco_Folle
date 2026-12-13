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
