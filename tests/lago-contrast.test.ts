import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {Dice3D} from '../src/ui/three/dice3d';
import {paintDraw} from '../src/ui/three/boardTextures';

it('entrambi i dadi hanno da uno a sei punti visibili sopra le facce',()=>{
  for(const die of new Dice3D(new T.Scene(),true).diceObjects){
    const dots=die.children.find(c=>c instanceof T.InstancedMesh) as T.InstancedMesh;
    const counts=new Map<string,number>();
    for(let i=0;i<dots.count;i++){
      const m=new T.Matrix4();dots.getMatrixAt(i,m);
      const n=new T.Vector3(0,1,0).transformDirection(m).round();
      const key=n.toArray().join(',');
      counts.set(key,(counts.get(key)??0)+1);
      expect(new T.Vector3(0,.005,0).applyMatrix4(m).dot(n)).toBeGreaterThan(.175);
    }
    expect([...counts.values()].sort()).toEqual([1,2,3,4,5,6]);
  }
});

it('ridisegna la faccia con il contenuto della nuova carta nella stessa texture',()=>{
  const text:string[]=[];
  const ctx={fillRect(){},beginPath(){},arc(){},fill(){},measureText:()=>({width:50}),fillText:(s:string)=>text.push(s)};
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  try{
    const first=paintDraw('sorte','prima');
    expect(text).toContain('prima');
    text.length=0;
    expect(paintDraw('sorte','seconda',first)).toBe(first);
    expect(text).toContain('seconda');
    expect(text).not.toContain('prima');
  }finally{vi.unstubAllGlobals();}
});
