import {test,expect} from '@playwright/test';
import {apri,nuovaPartita} from './aiuti';

test('musica · originale, si accende e si spegne e la scelta resta',async({page})=>{
  const esterni:string[]=[];
  page.on('request',r=>{if(/\.(mp3|ogg|m4a|wav)(\?|$)/.test(r.url()))esterni.push(r.url());});
  await apri(page,{'sdrogopoli-vista':'2d'});
  await nuovaPartita(page);
  const music=page.locator('[data-action=toggleMusic]:visible').first();
  await music.waitFor();
  const prima=await music.getAttribute('aria-pressed');
  await music.click();
  await expect(music).not.toHaveAttribute('aria-pressed',prima!);
  const dopo=await music.getAttribute('aria-pressed');
  await page.reload();
  await page.locator('[data-resume]').click();
  await expect(page.locator('[data-action=toggleMusic]:visible').first()).toHaveAttribute('aria-pressed',dopo!);
  await page.locator('[data-action=settings]:visible').first().click();
  await page.locator('#option-audio').click();
  await expect(page.locator('input[name=musicVolume]')).toBeVisible();
  await expect(page.locator('select[name=track]')).toHaveCount(0);
  // la musica nasce nel browser: nessun brano scaricato
  expect(esterni).toEqual([]);
});

test('la mia musica · spegne quella del gioco, tiene il link e resta dopo la ricarica',async({page})=>{
  const spotify:string[]=[];
  page.on('request',r=>{if(/spotify|scdn/.test(r.url()))spotify.push(r.url());});
  await apri(page,{'sdrogopoli-vista':'2d'});
  await nuovaPartita(page);
  const music=page.locator('[data-action=toggleMusic]').first();
  await expect(music).toHaveAttribute('aria-pressed','true');
  const apriAudio=async()=>{
    await page.locator('[data-action=settings]:visible').first().click();
    await page.locator('#option-audio').click();
  };
  await apriAudio();
  await page.locator('input[name=musicSource][value=own]').check();
  await expect(music).toHaveAttribute('aria-pressed','false');
  // il volume della musica del gioco non serve più: niente comando che non fa nulla
  await expect(page.locator('input[name=musicVolume]')).toBeHidden();
  await expect(page.locator('input[name=sfxVolume]')).toBeVisible();
  const open=page.locator('.own-music-open'),link=page.locator('input[name=musicLink]');
  await expect(open).toHaveAttribute('href','https://open.spotify.com/');
  await link.fill('ciao');
  await expect(page.locator('#music-link-error')).not.toBeEmpty();
  await link.fill('https://open.spotify.com/playlist/abc');
  await link.press('Enter');
  await expect(page.locator('#music-link-error')).toBeEmpty();
  await expect(open).toHaveAttribute('href','https://open.spotify.com/playlist/abc');
  await page.reload();
  await page.locator('[data-resume]').click();
  await expect(page.locator('[data-action=toggleMusic]').first()).toHaveAttribute('aria-pressed','false');
  await apriAudio();
  await expect(page.locator('input[name=musicSource][value=own]')).toBeChecked();
  await expect(link).toHaveValue('https://open.spotify.com/playlist/abc');
  // il gioco non contatta mai Spotify da solo: lo apre il giocatore
  expect(spotify).toEqual([]);
});
