import {test,expect,type Locator} from '@playwright/test';
import {apri,nuovaPartita} from './aiuti';

// Il runner Linux rasterizza via CPU. Solo la prova di interazione usa
// un buffer ridotto. La prova degli shader e i benchmark restano a piena scala.
const smoke=process.env.CI && !process.env.LAKE_LONG && !process.env.LAKE_RETINA;
test.use({deviceScaleFactor:process.env.LAKE_RETINA?2:smoke?.5:1});
test('Lago · monitor, campionamento e rapporto',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/shader error|VALIDATE_STATUS|GL_INVALID|WebGL: INVALID|program not valid/i.test(m.text()))errors.push(m.text());});
  await page.setViewportSize(smoke ? {width:960,height:650} : {width:1280,height:800});
  await apri(page,{...(smoke?{'sdrogopoli-velocita':'istantanea'}:{}),'sdrogopoli-musica':'0','sdrogopoli-vista':'3d','sdrogopoli-lago-ultra':'1'});
  await nuovaPartita(page);
  await page.locator('.board3d canvas').waitFor();
  const panel=page.locator('.lake-meter');
  await expect(panel).toBeHidden();
  await page.click('[data-action=settings]');
  // Verifica anche l'attivazione da tastiera. Il renderer software della CI
  // può impiegare secondi per ogni frame di stabilizzazione del puntatore.
  const activate=async(button:Locator)=>{
    await expect(button).toBeVisible({timeout:60000});
    await expect(button).toBeEnabled();
    await button.press('Enter');
  };
  await activate(page.locator('.lake-fps'));
  await activate(panel.getByText('15 min'));
  await activate(panel.getByText('Stop'));
  await activate(panel.getByText('↻ 60 s'));
  if(process.env.LAKE_LONG)await panel.getByText('↻ 60 s').waitFor({timeout:105000});
  else {
    await expect(panel.locator('pre')).toContainText('ultra · L0',{timeout:60000});
    await activate(panel.getByText('Stop'));
  }
  await expect(panel.locator('pre')).toContainText('FPS');
  const download=page.waitForEvent('download');
  await activate(panel.getByText('JSON'));
  const stream=await (await download).createReadStream();
  let json='';
  for await(const part of stream)json+=part;
  const {intervalsMs,...report}=JSON.parse(json);
  expect(report.maxPressure).toBe(0);
  expect(report.frames).toBeGreaterThan(0);
  expect(report.frames).toBe(intervalsMs.length);
  if(process.env.LAKE_LONG){
    console.log(report);
    expect(report.seconds).toBeGreaterThanOrEqual(60);
    if(process.env.LAKE_RETINA){
      expect(report.minPixels).toBeGreaterThan(2900000);
    }
  }
  expect(errors).toEqual([]);
  await activate(panel.getByRole('button',{name:'Chiudi'}));
  await expect(panel).toBeHidden();
});
