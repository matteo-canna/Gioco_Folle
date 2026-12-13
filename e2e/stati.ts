// Stati di prova del ciclo 3 nel browser (L12): carica una situazione da tests/fixtures/ciclo3/
// scrivendo nel browser i dati salvati (partita, ripresa, campagna, tavolo) e riaprendo il gioco.
// Nessun pulsante di prova nell'app: è come riaprire il gioco dopo averlo chiuso in quel momento.
//
//   await loadFixture(page, 'asta');          // partita all'asta, pronta da guardare
//   await loadFixture(page, 'asta', { prefs: { 'sdrogopoli-vista': '2d' } });
//   const phone = await openPhone(context, 'telefono-collegato');  // solo con la rete WebRTC
//
// Elenco e descrizioni: tests/fixtures/ciclo3/elenco.md. Per rigenerarli: npm run stati.
import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';

export interface FixtureFile {
  nome: string;
  descrizione: string;
  punto: string | null;
  localStorage: Record<string, string>;
  sessionStorage?: Record<string, string>;
  telefono?: { key: string; seat: number; code: string };
}

export function readFixture(name: string): FixtureFile {
  return JSON.parse(readFileSync(new URL(`../tests/fixtures/ciclo3/${name}.json`, import.meta.url), 'utf8'));
}

export interface LoadOptions {
  // preferenze in più (vista, velocità…), scritte dopo quelle dello stato
  prefs?: Record<string, string>;
  // true (di base): se il gioco propone "Riprendi la partita", la riprende
  resume?: boolean;
}

// Apre il gioco nello stato `name`. Scrive i dati solo al primo caricamento della pagina (come apri()).
export async function loadFixture(page: Page, name: string, opts: LoadOptions = {}): Promise<FixtureFile> {
  const fx = readFixture(name);
  await page.addInitScript(
    ([local, session, prefs]) => {
      if (sessionStorage.getItem('e2e-stato')) return;
      localStorage.clear();
      sessionStorage.clear();
      sessionStorage.setItem('e2e-stato', '1');
      for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
      for (const [k, v] of Object.entries(session)) sessionStorage.setItem(k, v);
      for (const [k, v] of Object.entries(prefs)) localStorage.setItem(k, v);
    },
    [fx.localStorage, fx.sessionStorage ?? {}, opts.prefs ?? {}] as const,
  );
  await page.goto('./');
  if (opts.resume !== false && fx.localStorage['sdrogopoli-partita']) {
    const button = page.locator('[data-resume]');
    await Promise.race([button.waitFor({ timeout: 10_000 }).then(() => button.click()), page.locator('.game').waitFor({ timeout: 10_000 })]).catch(() => {});
  }
  return fx;
}

// Apre un telefono collegato al tavolo dello stato (solo stati con "telefono"). Usa la chiave del
// telefono, così il tavolo gli ridà il suo posto. Serve la rete WebRTC: non funziona in CI senza rete.
export async function openPhone(context: BrowserContext, name: string): Promise<Page> {
  const fx = readFixture(name);
  if (!fx.telefono) throw new Error(`lo stato ${name} non ha un telefono`);
  const phone = await context.newPage();
  await phone.addInitScript((t) => {
    sessionStorage.setItem('sdrogopoli-chiave-tavolo', t.key);
    localStorage.setItem('sdrogopoli-benvenuto', '1');
  }, fx.telefono);
  await phone.goto(`./#tavolo=${fx.telefono.code}`);
  return phone;
}
