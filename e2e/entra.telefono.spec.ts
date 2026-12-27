// Entrare in una partita dal telefono: con il lettore QR dentro il gioco, con il codice stanza, o
// subito dal link del QR quando il telefono ricorda già nome e pedina.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function schermo(context: BrowserContext): Promise<{ page: Page; code: string }> {
  await context.addInitScript(() => localStorage.setItem('sdrogopoli-tutorial', '{"on":false}'));
  const page = await context.newPage();
  await page.goto('./?rete=locale');
  const code = (await page.locator('[data-phone-code]').textContent())!.trim();
  return { page, code };
}

// Fotocamera finta: un foglio con il QR un po' storto, preso dallo schermo che ospita (o un altro testo).
async function fotocamera(page: Page, svg: string): Promise<void> {
  await page.addInitScript((source) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const g = canvas.getContext('2d')!;
    const img = new Image();
    img.src = `data:image/svg+xml,${encodeURIComponent(source)}`;
    const draw = () => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#6b5a4a';
      g.fillRect(0, 0, 1280, 720);
      g.setTransform(1, 0.12, -0.18, 0.95, 700, 340);
      if (img.complete) g.drawImage(img, -160, -160, 320, 320);
    };
    setInterval(draw, 50);
    navigator.mediaDevices.getUserMedia = async () => {
      const s = canvas.captureStream(20);
      (window as unknown as { cam: MediaStream }).cam = s;
      return s;
    };
  }, svg);
}

const qrDi = (p: Page) => p.locator('.phone-qr-code svg').evaluate((el) => {
  el.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return el.outerHTML;
});

test('il pulsante inquadra il QR e porta al tavolo, e la fotocamera si spegne', async ({ context, page }) => {
  const oste = await schermo(context);
  await fotocamera(page, await qrDi(oste.page));
  await page.goto('./?rete=locale');
  const scan = page.locator('[data-join-scan]');
  await expect(scan).toBeInViewport({ ratio: 1 });
  await scan.click();
  await expect(page.locator('.join-top')).toContainText(oste.code);
  await expect(page.locator('.qr-scan')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { cam: MediaStream }).cam.getTracks().map((t) => t.readyState))).toEqual(['ended']);
  await expect(oste.page.locator('.setup-row[data-phone]')).toHaveCount(1);
});

test('un QR che non è di una partita non apre niente', async ({ page }) => {
  const { renderSVG } = await import('uqr');
  await fotocamera(page, renderSVG('https://example.com/?tavolo=ABC234', { border: 2 }));
  await page.goto('./?rete=locale');
  await page.click('[data-join-scan]');
  await expect(page.locator('[data-scan-status]')).toContainText('non è di una partita');
  expect(page.url()).toContain('Gioco_Folle/?rete=locale');
  await page.click('[data-scan-close]');
  await expect(page.locator('.qr-scan')).toHaveCount(0);
  await expect(page.locator('#setup-form')).toBeVisible();
});

for (const [errore, testo] of [['NotAllowedError', 'bloccata'], ['NotFoundError', 'Non trovo una fotocamera'], ['NotReadableError', 'non parte']]) {
  test(`senza fotocamera (${errore}) resta il codice da scrivere`, async ({ page }) => {
    await page.addInitScript((name) => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', name));
    }, errore);
    await page.goto('./?rete=locale');
    await page.click('[data-join-scan]');
    await expect(page.locator('[data-scan-status]')).toContainText(testo);
    await page.click('[data-scan-type]');
    await expect(page.locator('#online-code')).toBeFocused();
  });
}

test('si entra scrivendo il codice stanza, anche minuscolo e con uno spazio', async ({ context, page }) => {
  const oste = await schermo(context);
  await page.goto('./?rete=locale');
  await page.fill('#online-code', 'O0');
  await page.press('#online-code', 'Enter');
  await expect(page.locator('[data-online-error]')).toContainText('6 caratteri');
  await page.fill('#online-code', `${oste.code.slice(0, 3)} ${oste.code.slice(3)}`.toLowerCase());
  await page.press('#online-code', 'Enter');
  await expect(page.locator('.join-top')).toContainText(oste.code);
  // prima volta su questo telefono: una sola domanda, chi sei
  await expect(page.locator('[data-join-title]')).toHaveText('Chi sei?');
});

test('chi ha già giocato entra dal QR senza altre domande', async ({ context, page }) => {
  const oste = await schermo(context);
  await page.addInitScript(() => {
    localStorage.setItem('sdrogopoli-nome-online', 'Bea');
    localStorage.setItem('sdrogopoli-pedina-online', 'pilota');
  });
  await page.goto(`./?rete=locale#tavolo=${oste.code}`);
  await expect(page.locator('[data-join-title]')).toHaveText('Tutto a posto, Bea!');
  await expect(oste.page.locator('input[name=p2]')).toHaveValue('Bea');
  await expect(oste.page.locator('.phone-qr-list')).toContainText('pronto');
  // si può sempre cambiare
  await page.click('[data-ready]');
  await expect(page.locator('[data-lobby-character=pilota]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-join-title]')).toHaveText('Chi sei?');
});
