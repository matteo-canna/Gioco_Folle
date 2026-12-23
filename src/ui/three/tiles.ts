import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { board, currentBoard } from '../../data';
import { centerTexture, spaceTexture } from './boardTextures';
import { hasDiorama } from './diorama';
import { boardSide, spaceCenter, textRotation, TILE } from './layout';
import { woodTex } from './materials';
import { Coast } from './coast';

// Fregio d'ottone sulla cornice di lacca: il nome del gioco e una fila di rombi, senza frecce né scale graduate.
function engraving(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 144;
  const ctx = c.getContext('2d')!;
  const gold = ctx.createLinearGradient(0, 0, 0, c.height);
  gold.addColorStop(0, '#f8dc94');
  gold.addColorStop(0.5, '#e2ab4a');
  gold.addColorStop(1, '#c98f35');
  ctx.fillStyle = gold;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '64px Titan, sans-serif';
  ctx.fillText('GIOCO FOLLE!', 1024, 76, 620);
  for (const [y, h] of [[12, 5], [24, 2], [118, 2], [127, 5]]) ctx.fillRect(0, y, 2048, h);
  const rhomb = (x: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x - r * 1.5, 72);
    ctx.lineTo(x, 72 - r);
    ctx.lineTo(x + r * 1.5, 72);
    ctx.lineTo(x, 72 + r);
    ctx.fill();
  };
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    rhomb(1024 + side * (380 + i * 76), i % 2 ? 7 : 17);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function buildBoard(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const tiles: THREE.Mesh[] = [];
  const buildings: THREE.Group[] = [];
  const g = boardSide();
  const id = currentBoard();
  const coast = new Coast(scene, g + 2.04, id);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffdebc, metalness: 0.32, roughness: 0.29, emissive: 0x59320a });
  const enamel = new THREE.MeshStandardMaterial({
    color: id === 'lago' ? 0x393246 : 0x5a1529,
    roughness: id==='lago'?.26:.42, metalness: 0.22,
    ...(id==='lago'?{bumpMap:woodTex('walnut'),bumpScale:.013}:{}),
  });
  const layer = (span: number, y: number, h: number, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(span, h, span, 3, Math.min(0.09, h * 0.45)), mat);
    mesh.position.y = y;
    // Le superfici opache delle caselle e della città coprono quasi tutta
    // la base. Disegnando il legno per ultimo il depth test evita gli strati nascosti.
    if(id==='lago')mesh.renderOrder=10-y;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  layer(g + 2.04, -0.37, 0.35, new THREE.MeshStandardMaterial({ map: woodTex('walnut'), roughness: 0.42 }));
  layer(g + 2.07, -0.37, 0.044, gold);
  layer(g + 1.97, -0.202, 0.09, gold);
  layer(g + 1.88, -0.123, 0.165, enamel);
  layer(g + 0.09, -0.066, 0.036, gold);
  layer(g + 0.03, -0.057, 0.036, new THREE.MeshStandardMaterial({ color: 0x142329 }));
  // Filetto esterno continuo e borchie bombate sugli angoli del telaio.
  const trimGeo = new RoundedBoxGeometry(g+1.66,.067,.067,2,.028);
  const rails = new THREE.InstancedMesh(trimGeo,gold,4);
  const caps = new THREE.InstancedMesh(new THREE.SphereGeometry(1,16,8),gold,4);
  for(let i=0;i<4;i++){
    const side = new THREE.Matrix4().makeRotationY(i*Math.PI/2);
    rails.setMatrixAt(i,side.clone().multiply(new THREE.Matrix4().makeTranslation(0,-.018,g/2+.83)));
    caps.setMatrixAt(i,side.multiply(new THREE.Matrix4().makeTranslation(g/2+.725,-.034,g/2+.725))
      .scale(new THREE.Vector3(.155,.096,.155)));
  }
  scene.add(rails,caps);
  if(id==='lago'){
    const brass=new THREE.MeshStandardMaterial({color:0xe7a33b,metalness:.72,roughness:.27});
    const brackets=new THREE.InstancedMesh(new RoundedBoxGeometry(.65,.069,.136,2,.031),brass,8);
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const corner=new THREE.Matrix4().makeRotationY(i*Math.PI/2);
      corner.multiply(new THREE.Matrix4().makeTranslation(g/2+(j?.74:.48),-.011,g/2+(j?.48:.74)));
      brackets.setMatrixAt(i*2+j,corner.multiply(new THREE.Matrix4().makeRotationY(j*Math.PI/2)));
    }
    scene.add(brackets);
  }
  const rail = new THREE.MeshBasicMaterial({ map: engraving(), transparent: true, depthWrite: false, toneMapped: false });
  const strip = new THREE.PlaneGeometry(g - 0.32, 0.76).rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(strip, rail);
    band.rotation.y = i * Math.PI / 2;
    band.position.set(0, -0.036, g / 2 + 0.45).applyQuaternion(band.quaternion);
    if(id!=='lago')scene.add(band);
  }

  if (!hasDiorama(id)) {
    const center = new THREE.Mesh(
      new THREE.PlaneGeometry(g - 2 + 0.04, g - 2 + 0.04),
      new THREE.MeshStandardMaterial({ map: centerTexture(renderer, id), roughness: 0.86 }),
    );
    center.rotation.x = -Math.PI / 2;
    center.position.y = -0.03;
    center.receiveShadow = true;
    scene.add(center);
  }

  const geo = new RoundedBoxGeometry(TILE, id==='lago'?.142:.094, TILE, id==='lago'?3:2, id==='lago'?.054:.038);
  geo.clearGroups();
  geo.addGroup(0, geo.attributes.position.count / 3, 0);
  geo.addGroup(geo.attributes.position.count / 3, geo.attributes.position.count / 6, 1);
  geo.addGroup(geo.attributes.position.count / 2, geo.attributes.position.count / 2, 0);
  board.spaces.forEach((space, i) => {
    const tex = spaceTexture(space, renderer);
    tex.center.set(0.5, 0.5);
    tex.rotation = textRotation(i);
    const top = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.57, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.08,
    });
    if(id==='lago'){
      top.bumpMap=tex;
      top.bumpScale=.0018;
      top.roughness=.46;
      tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    }
    const tile = new THREE.Mesh(geo, [gold, top]);
    tile.position.copy(spaceCenter(i)).setY(id==='lago'?-.068:-.044);
    if(id==='lago')tile.renderOrder=1;
    tile.receiveShadow = true;
    tile.userData.spaceId = space.id;
    scene.add(tile);
    tiles.push(tile);

    const group = new THREE.Group();
    group.position.copy(spaceCenter(i));
    scene.add(group);
    buildings.push(group);
  });
  const base = enamel.color.clone();
  const trim = gold.color.clone();
  function finish(style: 'classic' | 'ivory' | 'jade' | 'ruby' | 'sapphire') {
    const colors = { classic: [base,trim], ivory: [0xd9c899,0xd18c52], jade: [0x07614d,0x68e4b7], ruby: [0x751938,0xf39786], sapphire: [0x13346d,0x90dafa] };
    enamel.color.set(colors[style][0]);
    gold.color.set(colors[style][1]);
    gold.emissive.copy(gold.color).multiplyScalar(0.09);
  }
  return { tiles, buildings, coast, finish };
}

export function tileEdges(tiles: THREE.Mesh[]) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.shadowColor = '#fff';
  ctx.shadowBlur = 9;
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(9, 9, 110, 110, 9);
  ctx.stroke();
  const map = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2);
  return tiles.map(tile => {
    const edge = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map, toneMapped: false, transparent: true, depthWrite: false, opacity: 0,
    }));
    edge.position.y = currentBoard()==='lago'?.079:.055;
    tile.add(edge);
    return edge;
  });
}
