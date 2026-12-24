import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { createCharacter, type Pose } from '../src/ui/three/characters3d';
import { CAST } from '../src/ui/three/cast';
import { knownCharacter } from '../src/ui/characters';

vi.mock('../src/ui/motion', () => ({ motionReduced: () => false }));

const look = (character: string) => ({ character, color: '#e4572e', hat: true, cape: true, item: '' });
const skinOf = (root: T.Object3D) => {
  let mesh: T.SkinnedMesh | undefined;
  root.traverse((o) => { if (o instanceof T.SkinnedMesh) mesh = o; });
  return mesh!;
};
const at = (root: T.Object3D, name: string) => root.getObjectByName(name)!.getWorldPosition(new T.Vector3());

describe.each(Object.keys(CAST))('personaggio rifatto: %s', (id) => {
  it('ha pesi delle ossa corretti e resta leggero sul tabellone', () => {
    expect(knownCharacter(id)).toBe(true);
    const near = createCharacter(look(id), 1), far = createCharacter(look(id), .5);
    const g = skinOf(near.root).geometry, w = g.attributes.skinWeight;
    for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 4);
    expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
    const small = skinOf(far.root).geometry.index!.count / 3;
    expect(small).toBeLessThan(g.index!.count / 3);
    expect(small).toBeLessThan(16000);
    near.dispose(); far.dispose();
  });

  it('si muove in ogni posa senza valori rotti', () => {
    const piece = createCharacter(look(id), 1);
    for (const pose of ['idle', 'walk', 'run', 'jump', 'cheer', 'collect', 'build', 'surprise', 'hit', 'sit', 'defeat'] as Pose[]) {
      piece.play(pose);
      for (let i = 0; i < 40; i++) piece.update(1 / 30);
      piece.root.updateMatrixWorld(true);
      piece.root.traverse((o) => expect(o.matrixWorld.elements.every(Number.isFinite)).toBe(true));
    }
    piece.dispose();
  });

  it('da fermo tiene i piedi sulla base anche mentre sposta il peso', () => {
    const piece = createCharacter(look(id), 1);
    for (let i = 0; i < 60; i++) piece.update(1 / 30);
    piece.root.updateMatrixWorld(true);
    const start = ['foot-1', 'foot1'].map((n) => at(piece.root, n));
    for (let i = 0; i < 90; i++) {
      piece.update(1 / 30);
      piece.root.updateMatrixWorld(true);
      ['foot-1', 'foot1'].forEach((n, k) => expect(at(piece.root, n).distanceTo(start[k])).toBeLessThan(.02));
    }
    piece.dispose();
  });

  it('con il movimento ridotto resta immobile', () => {
    const piece = createCharacter(look(id), 1);
    piece.update(.1, false, true);
    piece.root.updateMatrixWorld(true);
    const hand = at(piece.root, 'hand1');
    for (let i = 0; i < 20; i++) piece.update(.1, false, true);
    piece.root.updateMatrixWorld(true);
    expect(at(piece.root, 'hand1').distanceTo(hand)).toBeLessThan(1e-6);
    piece.dispose();
  });
});

it('ogni personaggio rifatto cammina a modo suo', () => {
  const gaits = Object.values(CAST).map((c) => JSON.stringify(c.gait));
  expect(new Set(gaits).size).toBe(gaits.length);
});

it("l'ombrello resta lontano dal viso durante l'attesa", () => {
  for (const id of Object.keys(CAST)) {
    const piece = createCharacter({ ...look(id), accessory: 'acc-ombrello' }, 1);
    let up = 0;
    const height = () => { piece.root.updateMatrixWorld(true); return at(piece.root, 'hand-1').y - at(piece.root, 'head').y; };
    for (let i = 0; i < 360; i++) { piece.update(1 / 30); up = Math.max(up, height()); }
    expect(up, id).toBeLessThan(.02);
    piece.dispose();
  }
});
