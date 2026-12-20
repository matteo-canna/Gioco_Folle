import {expect,it} from 'vitest';
import {LakeBudget} from '../src/ui/three/lake/performance';

it('Lago riduce progressivamente il carico e recupera solo con margine stabile',()=>{
  const b=new LakeBudget();
  expect(b.sample(10)).toBe(false);
  for(let i=0;i<60;i++)b.sample(1/60);
  expect(b.level).toBe(0);
  for(let i=0;i<40;i++)b.sample(.08);
  expect(b.level).toBe(3);
  const ratio=b.ratio(1920,1080,2,true);
  expect(1920*1080*ratio*ratio).toBeLessThanOrEqual(930001);
  for(let i=0;i<120;i++)b.sample(1/60);
  expect(b.level).toBe(3);
  for(let i=0;i<1000;i++)b.sample(1/60);
  expect(b.level).toBe(0);
  expect(b.ratio(1280,720,1,false)).toBe(1);
});

it('salvaguarda anche il rendering con fotogrammi sopra un secondo',()=>{
  const b=new LakeBudget();
  expect(b.sample(2)).toBe(false);
  expect(b.sample(1.3)).toBe(false);
  expect(b.sample(1.1)).toBe(true);
  expect(b.level).toBe(3);
});
