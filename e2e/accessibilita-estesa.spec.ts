// Accessibilità estesa (C4): axe su tutte le schermate principali (asta, scambio, debito,
// costruzione, account, musica, fine partita), nomi delle caselle in IT/EN/ES su 4 schermi
// (1440, 1024, 390, 360 px) e ordine di lettura / annunci unici.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { apri, nuovaPartita } from './aiuti';
import { loadFixture } from './stati';

async function erroriGravi(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')})`);
}

const SCHERMI_STATI = [
  ['desktop-1440', { width: 1440, height: 900 }],
  ['mobile-390', { width: 390, height: 844 }],
] as const;

for (const [label, viewport] of SCHERMI_STATI) {
  test(`axe senza errori gravi su asta, scambio, debito, costruzione, fine partita (${label})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const prefs = { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'lenta', 'sdrogopoli-tutorial': '{"on":false}' };

    for (const nome of ['asta', 'scambio-aperto', 'debito', 'costruzione', 'fine-giri'] as const) {
      await loadFixture(page, nome, { prefs });
      await expect(page.locator('.game')).toBeVisible();
      expect(await erroriGravi(page), `${nome} (${label})`).toEqual([]);
      // Nessun elemento usa tabindex positivo che rompe l'ordine logico di lettura.
      const badTabIndex = await page.evaluate(() => document.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])').length);
      expect(badTabIndex, `tabindex positivi in ${nome}`).toBe(0);
    }
  });

  test(`axe senza errori gravi su finestra account e impostazioni musica (${label})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await apri(page, { 'sdrogopoli-vista': '2d', 'sdrogopoli-velocita': 'istantanea' });

    // Finestra account
    const chip = page.locator('.account-chip').first();
    await chip.waitFor();
    await chip.click();
    await expect(page.locator('.account-dialog')).toBeVisible();
    expect(await erroriGravi(page), `account (${label})`).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.account-dialog')).toHaveCount(0);

    // Finestra impostazioni -> scheda audio / musica
    await page.click('[data-settings]');
    await expect(page.locator('.settings-dialog')).toBeVisible();
    await page.locator('#option-audio').click();
    await expect(page.locator('input[name=sfxVolume]')).toBeVisible();
    expect(await erroriGravi(page), `musica (${label})`).toEqual([]);
    await page.keyboard.press('Escape');
  });
}

const VIEWPORTS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '1024', width: 1024, height: 768 },
  { name: '390', width: 390, height: 844 },
  { name: '360', width: 360, height: 740 },
] as const;

test('nomi delle caselle in IT, EN ed ES su 4 misure di schermo: trattini morbidi presenti e niente tagli grezzi', async ({ browser }) => {
  for (const lang of ['it', 'en', 'es'] as const) {
    const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await apri(page, {
        'sdrogopoli-vista': '2d',
        'sdrogopoli-velocita': 'istantanea',
        'sdrogopoli-impostazioni': JSON.stringify({ lang }),
      });
      await nuovaPartita(page);
      await expect(page.locator('.board .space .name').first()).toBeVisible();

      // Verifica trattini morbidi sulle parole lunghe (incluse quelle inglesi come Surprises / Lingotto Station)
      const names = await page.evaluate(() =>
        [...document.querySelectorAll('.board .space .name')].map((el) => el.textContent ?? ''),
      );
      expect(names.length).toBeGreaterThanOrEqual(40);
      if (lang === 'en') {
        const surprises = names.find((n) => n.replace(/\u00AD/g, '') === 'Surprises');
        const lingotto = names.find((n) => n.replace(/\u00AD/g, '') === 'Lingotto Station');
        const disabled = names.find((n) => n.replace(/\u00AD/g, '') === 'Disabled Parking Fine');
        expect(surprises, 'Surprises con trattini morbidi').toContain('\u00AD');
        expect(lingotto, 'Lingotto Station con trattini morbidi').toContain('\u00AD');
        expect(disabled, 'Disabled Parking Fine con trattini morbidi').toContain('\u00AD');
      }

      // Controlla su tutte e 4 le misure che nessun testo di casella esca di brutto oltre il proprio spazio
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        const overflow = await page.evaluate(() => {
          const bad: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>('.board .space .name')) {
            if (el.clientWidth === 0) continue;
            if (el.scrollWidth > el.clientWidth + 4) {
              bad.push(`${el.textContent?.replace(/\u00AD/g, '')}: scroll=${el.scrollWidth} > client=${el.clientWidth}`);
            }
          }
          return bad;
        });
        expect(overflow, `overflow nomi caselle (${lang} @ ${vp.name}px)`).toEqual([]);
        // nessuna parola va a capo senza trattino: si confronta la riga di ogni lettera con la precedente
        const broken = await page.evaluate(() => {
          const bad = new Set<string>();
          const range = document.createRange();
          for (const el of document.querySelectorAll<HTMLElement>('.board .space .name')) {
            if (el.clientWidth === 0) continue;
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              const text = node.textContent ?? '';
              let last: DOMRect | null = null;
              for (let i = 0; i < text.length; i++) {
                if (/[\s\u00AD]/.test(text[i])) continue;
                range.setStart(node, i);
                range.setEnd(node, i + 1);
                const box = range.getBoundingClientRect();
                const inWord = i > 0 && /\p{L}/u.test(text[i]) && /\p{L}/u.test(text[i - 1]);
                // sui lati verticali del tabellone le righe scorrono in orizzontale
                if (inWord && last && box.top > last.top + last.height * 0.6 && box.left < last.left) bad.add(`${text.replace(/\u00AD/g, '')} (${text.slice(0, i)}|${text.slice(i)})`);
                last = box;
              }
            }
          }
          return [...bad];
        });
        expect.soft(broken, `parole spezzate senza trattino (${lang} @ ${vp.name}px)`).toEqual([]);
      }
    } finally {
      await context.close();
    }
  }
});
