import { SkinnedMesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { cleanLook } from '../src/net/sanitize';
import { newGame } from './helpers';
import { missionProgress } from '../src/ui/expedition';
import { defaultAppearance, CHARACTERS } from '../src/ui/characters';
import { createCharacter } from '../src/ui/three/characters3d';
import { CAST } from '../src/ui/three/cast';
import { Terrain, dioramaData } from '../src/ui/three/diorama';
import { streets, streetLife, alpineRiver, scenery } from '../src/ui/three/landscape';
import { weatherFor } from '../src/ui/three/weather';
import { renderTurnActions } from '../src/ui/view';
import { board } from '../src/data';

describe('Ricompense locali', () => {
  it('non somma giocatori diversi e non premia spettatori o avversari', () => {
    const s = newGame();
    s.stats[0].bought = 1;
    s.stats[1].bought = 2;
    s.stats[1].rentReceived = 300;
    expect(missionProgress(s,[0,1],[])[0].done).toBe(false);
    expect(missionProgress(s,[0],[])[1].done).toBe(false);
    expect(missionProgress(s,[],[])).toEqual([]);
    s.players[1].isBot = true;
    expect(missionProgress(s,[0,1],[])[1].done).toBe(false);
  });
  it('mantiene le cornici sbloccate senza modificare lo stato', () => {
    const s = newGame();
    Object.assign(s.stats[0],{bought:3, built:4, rentReceived:200});
    const snapshot = structuredClone(s);
    const rewards = missionProgress(s,[0],[]).filter(m => m.done).map(m => m.reward);
    expect(rewards).toEqual(['jade','ruby','sapphire']);
    expect(missionProgress(newGame(), [0], rewards).every(m => m.done)).toBe(true);
    expect(s).toEqual(snapshot);
  });
  it('durante un’asta segreta mostra l’avanzamento senza rivelare le offerte', () => {
    const s = newGame();
    s.phase = 'auction';
    s.auction = {spaceId:board.spaces[1].id, bidders:[0,1], turn:1, highestBid:0, highestBidder:null, secret:true, sealedBids:{0:977}};
    const html = renderTurnActions(s);
    expect(html).toContain('<progress');
    expect(html).not.toContain('977');
    expect(html).not.toContain('bid-seats');
  });
});

describe('Attori e scenari', () => {
  it('conserva gli accessori validi online e scarta le opzioni sconosciute', () => {
    const look = {...defaultAppearance(0), hat:false, item:'capeOnly', baseStyle:'coin'};
    expect(cleanLook(look,0)).toEqual(look);
    const invalid = cleanLook({...look,item:'?',baseStyle:'?',hat:'false'},0);
    expect(invalid.hat).toBe(true);
    expect(invalid.item).toBe('');
    expect(invalid.baseStyle).toBeUndefined();
  });
  it('tutte le pedine hanno uno scheletro coerente con la geometria', () => {
    for (const c of CHARACTERS) {
      const piece = createCharacter({...defaultAppearance(0),character:c.id},1);
      let mesh!:SkinnedMesh;
      piece.root.traverse(o => { if(o instanceof SkinnedMesh) mesh=o; });
      piece.root.updateMatrixWorld(true);
      mesh.skeleton.update();
      const {bones,boneMatrices}=mesh.skeleton;
      const {skinIndex:skin,skinWeight:weight,position:positions}=mesh.geometry.attributes;
      const used=new Set<number>();
      for(let i=0;i<skin.count;i++) for(let j=0;j<4;j++) if(weight.getComponent(i,j)>0) used.add(skin.getComponent(i,j));
      for(const name of ['pupils','brow-1','brow1','elbow-1','elbow1','calf-1','calf1','smile']){
        const index=bones.findIndex(b=>b.name===name);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(used.has(index)).toBe(true);
      }
      for(const name of ['brow-1','brow1','eyes']) expect(bones.find(b=>b.name===name)!.parent?.name).toBe('head');
      expect(bones.map(b=>b.name)).toEqual(expect.arrayContaining(['fabric','scarf']));
      expect(boneMatrices.every(Number.isFinite)).toBe(true);
      expect(positions.count).toBeGreaterThan(1000);
      expect(positions.array.every(Number.isFinite)).toBe(true);
      expect([...used].every(i => i < bones.length)).toBe(true);
      piece.dispose();
    }
    expect(Object.keys(CAST).sort()).toEqual(CHARACTERS.map(c=>c.id).sort());
  });
  it('le reazioni lasciano il posto alla posa di base, anche con movimento ridotto', () => {
    const piece = createCharacter(defaultAppearance(0),0.5);
    vi.stubGlobal('document', {documentElement:{dataset:{motion:'pieno'}}});
    try {
      piece.setBase('run');
      piece.react('collect');
      piece.update(0.1);
      expect(piece.reacting).toBe(true);
      piece.update(1);
      expect(piece.reacting).toBe(false);
      document.documentElement.dataset.motion = 'ridotto';
      piece.react('hit');
      piece.update(0);
      expect(piece.reacting).toBe(false);
    } finally { piece.dispose(); vi.unstubAllGlobals(); }
  });
  it.each(['lago','alpi','venti'])('le passeggiate di %s seguono il terreno', id => {
    const t = new Terrain(dioramaData(id)!);
    if (id === 'alpi') alpineRiver(t);
    const scene = scenery(t,id,streets(id));
    expect(scene.children.length).toBeGreaterThan(20);
    const life = streetLife(t, streets(id), new T.MeshBasicMaterial());
    for (const m of life.actors) {
      let wet = 0;
      const last=m.obj.position.clone();
      let largest=0;
      for (let time=0; time<44; time+=0.1) {
        m.step(time);
        const {x,y,z} = m.obj.position;
        largest=Math.max(largest,Math.hypot(x-last.x,z-last.z));
        last.copy(m.obj.position);
        expect(y).toBeGreaterThanOrEqual(t.heightAt(x,z));
        if (t.isWater(x,z) || y < (t.level ?? 0)) wet++;
      }
      expect(wet).toBe(0);
      expect(largest).toBeLessThan(.18);
    }
    expect(weatherFor(id,3,'auto')).toBe(id === 'alpi' ? 'snow' : 'rain');
    expect(weatherFor(id,3,'clear')).toBe('clear');
  });
});
