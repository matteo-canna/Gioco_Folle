import {test,expect} from '@playwright/test';
import {apri,nuovaPartita} from './aiuti';

test.use({deviceScaleFactor:process.env.LAKE_RETINA?2:1});
test('Lago · monitor, campionamento e rapporto',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/shader error|VALIDATE_STATUS|GL_INVALID|WebGL: INVALID|program not valid/i.test(m.text()))errors.push(m.text());});
  await page.setViewportSize({width:1280,height:800});
  await apri(page,{'sdrogopoli-musica':'0','sdrogopoli-vista':'3d','sdrogopoli-lago-ultra':'1'});
  await nuovaPartita(page);
  await page.locator('.board3d canvas').waitFor();
  const panel=page.locator('.lake-meter');
  await expect(panel).toBeHidden();
  await page.click('[data-action=settings]');
  // La compilazione degli shader Ultra può ritardare la stabilità del dialogo in CI.
  await page.locator('.lake-fps').click();
  await panel.getByText('15 min').click();
  await panel.getByText('Stop').click();
  await panel.getByText('↻ 60 s').click();
  if(process.env.LAKE_LONG)await panel.getByText('↻ 60 s').waitFor({timeout:105000});
  else {
    await expect(panel.locator('pre')).toContainText('ultra · L0',{timeout:60000});
    await panel.getByText('Stop').click();
  }
  await expect(panel.locator('pre')).toContainText('FPS');
  const download=page.waitForEvent('download');
  await panel.getByText('JSON').click();
  const stream=await (await download).createReadStream();
  let json='';
  for await(const part of stream)json+=part;
  const {intervalsMs,...report}=JSON.parse(json);
  expect(report.maxPressure).toBe(0);
  expect(report.frames).toBe(intervalsMs.length);
  if(process.env.LAKE_LONG){
    console.log(report);
    expect(report.seconds).toBeGreaterThanOrEqual(60);
    if(process.env.LAKE_RETINA){
      expect(report.minPixels).toBeGreaterThan(2900000);
    }
  }
  expect(errors).toEqual([]);
  await panel.getByRole('button',{name:'Chiudi'}).click();
  await expect(panel).toBeHidden();
});
