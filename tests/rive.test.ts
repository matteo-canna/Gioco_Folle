import { signature } from '../src/ui/three/gestures';
import { expect, it, vi } from 'vitest';
import { islands } from '../src/ui/three/islands';
import { createCharacter } from '../src/ui/three/characters3d';
import { CHARACTERS, defaultAppearance } from '../src/ui/characters';

it.each(['lago','alpi','venti'])('%s mantiene i rilievi fuori dal telaio', id=>{
  const shore=islands(id,13);
  const vertices=shore.geometry.getAttribute('position');
  let gap=Infinity;
  for(let i=0;i<vertices.count;i++){
    gap=Math.min(gap,Math.max(Math.abs(vertices.getX(i)),Math.abs(vertices.getZ(i)))-6.5);
  }
  expect(gap).toBeGreaterThan(.8);
  expect(vertices.count/3).toBeLessThan(8000);
  shore.geometry.dispose();
  shore.material.dispose();
});

it('la sorpresa solleva le sopracciglia, poi torna la posa di riposo',()=>{
  const piece=createCharacter(defaultAppearance(0),1);
  vi.stubGlobal('document',{documentElement:{dataset:{motion:'pieno'}}});
  try {
    const brow=piece.root.getObjectByName('brow1')!;
    const start=brow.position.y;
    piece.react('surprise');
    piece.update(.15);
    expect(brow.position.y).toBeGreaterThan(start+.04);
    piece.update(1);
    expect(brow.position.y).toBeCloseTo(start,2);
    expect(piece.reacting).toBe(false);
  } finally {
    vi.unstubAllGlobals();
    piece.dispose();
  }
});


it('ogni mestiere ha una sequenza distinta di movimenti delle braccia e del busto',()=>{
  const poses=CHARACTERS.map(({id})=>[.12,.34,.61].flatMap(t=>signature(id,t)));
  expect(poses.every(values=>values.every(Number.isFinite))).toBe(true);
  expect(new Set(poses.map(values=>values.join(','))).size).toBe(20);
});
