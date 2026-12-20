import {test,expect} from '@playwright/test';
import {apri,nuovaPartita} from './aiuti';

const smoke=process.env.CI && !process.env.LAKE_BENCH;
test.use({deviceScaleFactor:smoke?.5:1});

test('Lago · studio fotografico e ritorno al tavolo',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.setViewportSize({width:1280,height:800});
  await apri(page,{...(smoke?{'sdrogopoli-velocita':'istantanea'}:{}),'sdrogopoli-vista':'3d','sdrogopoli-lago-ultra':'1'});
  await nuovaPartita(page);
  await page.locator('.board3d canvas').waitFor();
  await page.locator('.view-buttons [data-action=cinema]:visible').first().click();
  const panel=page.locator('.lake-studio');
  await panel.locator('summary').click();
  if(process.env.LAKE_BENCH){
    console.log('Benchmark',await page.evaluate(async()=>{
      const board=document.querySelector<HTMLElement>('.board3d')!;
      board.dataset.measure='';
      const gl=board.querySelector('canvas')!.getContext('webgl2')!;
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      const renderer=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'';
      const times:number[]=[];
      for(let j=0;j<25;j++)times.push(await new Promise<number>(done=>requestAnimationFrame(done)));
      const deltas=times.slice(5).map((v,i)=>v-times[i+4]).sort((a,b)=>a-b);
      return {renderer,median:deltas[10],p95:deltas[18],fps:20000/(times[24]-times[4]),gpu:board.dataset.measure};
    }));
  }
  await panel.locator('select').selectOption('rain');
  await panel.locator('input').first().fill('18');
  await expect(panel.locator('output')).toHaveText('18:00');
  await panel.getByRole('button',{name:'Strada'}).click();
  await page.keyboard.press('w');
  await expect(panel.getByRole('button',{name:'Panorama'})).toBeVisible();
  await page.locator('.leave-film').click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('.board3d canvas')).toBeVisible();
  expect(errors).toEqual([]);
});
