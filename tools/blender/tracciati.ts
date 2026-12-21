// Esporta le stesse curve e i boschetti del motore per il posizionamento in Blender.
import { writeFileSync } from 'node:fs';
import { dioramaData,Terrain } from '../../src/ui/three/diorama';
import { streets,woodland } from '../../src/ui/three/landscape';

const data=dioramaData('lago')!;
const roads=streets('lago');
const village=woodland(new Terrain(data),'lago',roads,data);
const paths=roads.flatMap(r=>r.getSpacedPoints(Math.ceil(r.getLength()/.06))
  .map(p=>[p.x,p.z]));
const sites=village.trees.map(([x,z,s])=>[x,z,s]);
writeFileSync('tools/blender/tracciati.json',
  JSON.stringify({paths,sites},(_,v)=>typeof v==='number'?Math.round(v*10000)/10000:v)+'\n');
