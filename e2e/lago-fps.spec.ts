import {test,expect} from '@playwright/test';
import {apri,nuovaPartita} from './aiuti';

test('Lago · monitor, campionamento e rapporto',async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  await apri(page,{'sdrogopoli-vista':'3d','sdrogopoli-lago-ultra':'1'});
  await nuovaPartita(page);
  await page.locator('.board3d canvas').waitFor();
  const panel=page.locator('.lake-meter');
  await expect(panel).toBeHidden();
  await page.click('[data-action=settings]');
  await page.locator('.lake-fps').click({timeout:15000});
  await panel.getByText('Test 60 s').click();
  if(process.env.LAKE_LONG)await panel.getByText('↻ 60 s').waitFor({timeout:105000});
  else await panel.getByText('Stop').click();
  await expect(panel.locator('pre')).toContainText('FPS');
  const download=page.waitForEvent('download');
  await panel.getByText('JSON').click();
  const stream=await (await download).createReadStream();
  let json='';
  for await(const part of stream)json+=part;
  const {intervalsMs,...report}=JSON.parse(json);
  expect(report.frames).toBe(intervalsMs.length);
  if(process.env.LAKE_LONG){console.log(report);expect(report.seconds).toBeGreaterThanOrEqual(60);}
  await panel.getByRole('button',{name:'Chiudi'}).click();
  await expect(panel).toBeHidden();
});
