import {test,expect} from '@playwright/test';
import {apri,nuovaPartita} from './aiuti';

test('musica · MP3, impostazioni, pressione lunga e interruttore',async({page})=>{
  await page.addInitScript(()=>{
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){
      if(this.src.includes('la-passion'))Object.assign(window,{song:this});
      return play.call(this);
    };
  });
  await apri(page,{'sdrogopoli-vista':'2d'});
  await nuovaPartita(page);
  const music=page.locator('[data-action=toggleMusic]:visible').first();
  await music.waitFor();
  const playing=()=>page.evaluate(()=>{
    const song=(window as Window & {song?:HTMLAudioElement}).song;
    return !!song && !song.paused && song.currentTime>0 && song.loop;
  });
  await expect.poll(playing,{timeout:15000}).toBe(true);
  await page.click('[data-action=settings]');
  await page.locator('#option-audio').click();
  const track=page.locator('select[name=track]');
  await expect(track).toHaveValue('passion');
  await track.selectOption('classic');
  await expect.poll(playing).toBe(false);
  await page.locator('.settings-dialog button.primary').click();
  await music.click({delay:750});
  await page.getByRole('button',{name:/La Passion/}).click();
  await expect.poll(playing).toBe(true);
  await expect(music).toHaveAttribute('aria-pressed','true');
  await music.click();
  await expect.poll(playing).toBe(false);
  expect(await page.evaluate(()=>localStorage.getItem('sdrogopoli-passion'))).toBe('1');
});
