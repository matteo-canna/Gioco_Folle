import * as T from 'three';
import type { Appearance } from '../../engine';
import { characterDef } from '../characters';

const ink = 0x182137, gold = 0xffc64a, ivory = 0xfff8dc, red = 0xc53539;
type Uniform = [number, number, number, string, string, number];
const styles: Record<string, Uniform> = {
  banchiere: [0x127854, ink, 0x765033, 'top', 'coin', 1.05],
  poliziotto: [0x274370, 0x213152, 0x542a20, 'cap', 'badge', 0.96],
  ladro: [ink, 0x344256, 0x3e241e, 'beanie', 'bag', 1.23],
  muratore: [0xe4891c, 0x234374, 0x6a3621, 'hard', 'brick', 0.91],
  signora: [0x9956b5, 0xaf71ca, 0x8d7e83, 'sun', 'parasol', 0.87],
  detective: [0x9b6940, 0x4a3733, 0x452a24, 'fedora', 'lens', 0.98],
  sindaco: [0x294e6b, ink, 0xb9aca0, 'fedora', 'scroll', 0.92],
  pilota: [0xd73142, 0xb4162c, 0x482721, 'helmet', 'flag', 1.24],
  chef: [ivory, ink, 0x492526, 'chef', 'pan', 1.02],
  dottoressa: [0xf8fcff, 0x138794, 0x562921, 'nurse', 'case', 1.12],
  affarista: [0x533f76, ink, 0x31201d, 'fedora', 'case', 1.11],
  postino: [0x1e80bc, 0x1c3455, 0xae6328, 'cap', 'letter', 1.18],
  giornalista: [0x247570, 0x59402e, 0x9f4326, 'beret', 'camera', 1.07],
  aviatore: [0x88512c, 0x523835, 0x694029, 'pilot', 'prop', 1.13],
  pompiere: [0xbb2c24, ink, 0x69432b, 'hard', 'hose', 1.16],
  atleta: [0x198fb8, 0xe9a526, 0x241811, 'band', 'cup', 1.32],
  capitano: [0x1d385c, ivory, 0xd7d3c4, 'sailor', 'wheel', 0.94],
  mago: [0x582e85, ink, 0x271724, 'top', 'wand', 1.09],
  pasticcera: [0xf37c98, 0x993350, 0x643618, 'chef', 'cake', 1.17],
  giardiniere: [0x568139, 0x264944, 0x66371c, 'sun', 'flower', 0.99],
};

const sphere = new T.SphereGeometry(1,16,11);
const smallSphere = new T.SphereGeometry(1,9,6);
const barrel = new T.CylinderGeometry(1, 1, 1, 20);
const cone = new T.CylinderGeometry(0.74, 1, 1, 18);
const box = new T.BoxGeometry();
const hoop = new T.TorusGeometry(1, 0.11, 6, 24);

export function puppet(look: Appearance,lake=false) {
  const ball=lake?smallSphere:sphere;
  const id = characterDef(look.character).id;
  const [original, pants, hair, defaultHat, defaultProp, tempo] = styles[id];
  const gear=look.accessory;
  const hat=gear==='acc-cappello-paglia'?'sun':defaultHat;
  const prop=gear==='acc-ombrello'?'parasol':defaultProp;
  const suits:Record<string,number>={'abito-elegante':0x222334,'abito-marinaio':0x284fa0,'abito-alpino':0x246840,'abito-festa':0xc13070,'abito-oro':gold};
  const coat = Object.hasOwn(suits,look.outfit??'') ? suits[look.outfit!] : look.accentColor && /^#[0-9a-f]{6}$/i.test(look.accentColor) ? parseInt(look.accentColor.slice(1),16) : original;
  const skin = ['atleta', 'postino', 'giornalista'].includes(id) ? 0xb86946 : 0xf6b080;
  const bones: T.Bone[] = [];
  const joint = (name: string, parent: T.Bone | null, x: number, y: number, z = 0) => {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x, y, z);
    bones.push(b);
    parent?.add(b);
    b.updateWorldMatrix(true, false);
    return b;
  };
  const root = joint('hips', null, 0, 0.68);
  const chest = joint('chest', root, 0, 0.23);
  const fabric=joint('fabric',chest,0,.22,-.21);
  const scarf=joint('scarf',chest,.13,.22,.26);
  const head = joint('head', chest, 0, 0.8);
  const cheeks=lake?joint('cheeks',head,0,0):head;
  const locks=lake?joint('locks',head,0,0):head;
  const cap=lake?joint('cap',head,0,0):head;
  const eyes = joint('eyes', head, 0, 0.005, 0.411);
  const pupils = joint('pupils', eyes, 0, 0);
  const brows = [-1,1].map(s => joint('brow'+s, head, s*.185, .161, .386));
  const smile = joint('smile', head, 0, -0.212, 0.392);
  const limbs = [-1, 1].map(s => {
    const thigh = joint('thigh' + s, root, s * 0.151, 0);
    const calf = joint('calf' + s, thigh, 0, -0.27);
    const arm = joint('arm' + s, chest, s * 0.322, 0.245);
    const elbow = joint('elbow' + s, arm, 0, -0.29);
    const hand = joint('hand' + s, elbow, 0, -0.235, 0.018);
    return { thigh, calf, arm, elbow, hand, s };
  });
  const position: number[] = [], normal: number[] = [], color: number[] = [];
  const indices: number[] = [], skinIndex: number[] = [], skinWeight: number[] = [];
  function add(b: T.Bone, g: T.BufferGeometry, col: number, x: number, y: number, z: number,
               w: number, h: number, d: number, tilt = 0, pitch = 0) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, 0, tilt));
    m.scale(new T.Vector3(w, h, d)).setPosition(x, y, z).premultiply(b.matrixWorld);
    const n = new T.Matrix3().getNormalMatrix(m);
    const offset = position.length / 3;
    const c = new T.Color(col);
    const v = new T.Vector3(), index = bones.indexOf(b);
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m);
      position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(n).normalize();
      normal.push(v.x, v.y, v.z);
      color.push(c.r, c.g, c.b);
      skinIndex.push(index, 0, 0, 0);
      skinWeight.push(1, 0, 0, 0);
    }
    for (const i of g.index!.array) indices.push(i + offset);
  }

  add(chest, cone, coat, 0, 0.01, 0, 0.335, 0.59, 0.247);
  add(chest, cone, ivory, 0, 0.235, 0, 0.242, 0.13, 0.215);
  add(chest, box, id === 'sindaco' ? 0x31a666 : id === 'banchiere' ? 0x2456a8 : gold, 0, 0.055, 0.228, 0.073, 0.52, 0.032, 0.68);
  add(chest, barrel, ink, 0, -0.18, 0, 0.332, 0.075, 0.245);
  add(chest, box, gold, 0, -0.18, 0.252, 0.12, 0.08, 0.028);
  add(chest, ball, id === 'banchiere' ? ink : red, 0, 0.23, 0.22, 0.102, 0.064, 0.055);
  add(chest, ball, skin, 0, 0.354, 0, 0.153, 0.202, 0.15);
  if (id === 'signora' || id === 'pasticcera') add(root, cone, pants, 0, -0.14, 0, 0.39, 0.4, 0.31);
  if (look.cape && (id === 'mago' || look.item === 'cape' || look.item === 'capeOnly'))
    add(fabric, cone, coat, 0, -0.35, -0.14, 0.44, 0.78, 0.066, 0, 0.32);

  for (const { thigh, calf, arm, elbow, hand, s } of limbs) {
    add(thigh, barrel, pants, 0, -0.141, 0, 0.142, 0.32, 0.145);
    add(calf, barrel, pants, 0, -0.125, 0, 0.126, 0.27, 0.13);
    add(calf, ball, ink, 0, -0.296, 0.06, 0.15, 0.114, 0.21);
    add(calf, barrel, 0x100f19, 0, -0.36, 0.06, 0.155, 0.058, 0.217);
    add(arm, ball, coat, 0, -0.116, 0, 0.13, 0.229, 0.135);
    add(elbow, barrel, coat, 0, -0.084, 0, 0.105, 0.216, 0.112);
    add(elbow, barrel, gold, 0, -0.166, 0, 0.11, 0.045, 0.114);
    if(lake){
      for(let j=-1;j<=1;j++)add(hand,ball,skin,j*.059,-.079,.062,.039,.079,.062);
      add(calf,ball,ivory,0,-.309,.149,.143,.066,.132);
      add(arm,ball,coat,0,-.021,0,.147,.122,.148);
      add(elbow,ball,gold,0,-.151,.105,.038,.038,.022);
    }
    add(hand, ball, skin, 0, 0, 0, 0.119, 0.136, 0.123);
    add(hand, ball, skin, -s * 0.076, 0.028, 0.068, 0.056, 0.076, 0.056);
  }
  add(head, sphere, skin, 0, 0, 0, 0.492, 0.484, 0.447);
  add(head, sphere, hair, 0, 0.124, -0.088, 0.519, 0.461, 0.46);
  const long = ['dottoressa','signora','pasticcera','giornalista'].includes(id);
  for (const s of [-1, 1]) {
    add(head, ball, skin, s * 0.472, -0.036, 0, 0.093, 0.122, 0.087);
    add(locks, ball, hair, s * 0.417, long ? -0.09 : 0.12, 0.094, 0.094, long ? 0.336 : 0.18, 0.12);
    add(head, ball, hair, s * 0.213, 0.319, 0.276, 0.218, 0.123, 0.129, s * 0.22);
    add(cheeks, ball, 0xe28967, s * 0.288, -0.125, 0.337, 0.081, 0.047, 0.029);
    add(eyes, ball, ivory, s * 0.181, 0, 0.001, 0.111, 0.135, 0.047);
    add(pupils, ball, ink, s * 0.17, 0, 0.042, 0.065, 0.095, 0.03);
    add(pupils, ball, 0xffffff, s * 0.17 - 0.017, 0.038, 0.071, 0.022, 0.026, 0.012);
    add(brows[s < 0 ? 0 : 1], ball, hair, 0, 0, 0, 0.105, 0.025, 0.022, -s * 0.12);
    if (['mago','banchiere','capitano','chef','sindaco'].includes(id))
      add(head, ball, hair, s * 0.096, -0.157, 0.429, 0.131, 0.045, 0.045, s * 0.21);
    if (id === 'banchiere' || id === 'giornalista' || id === 'affarista')
      add(head, hoop, id === 'banchiere' ? gold : ink, s * 0.18, 0, 0.476, 0.14, 0.145, 0.118);
  }
  add(head, ball, skin, 0, -0.083, 0.444, 0.078, 0.066, 0.074);
  add(smile, ball, 0x7d302a, 0, 0, 0, 0.111, 0.051, 0.033);
  add(smile, ball, ivory, 0, 0.017, 0.018, 0.09, 0.024, 0.02);
  // Segni di mestiere integrati nella stessa geometria e solidali con il busto.
  if (id === 'ladro') add(head, ball, ink, 0, 0, .39, .382, .133, .058);
  if (id === 'sindaco') {
    [0x11855b, ivory, red].forEach((c,i) => add(chest, box, c, (i-1)*.048, .015, .255, .048, .55, .025, -.68));
  }
  for (const side of [-1,1]) {
    if (id === 'muratore' || id === 'giardiniere')
      add(chest, box, 0x234374, side*.15,.1,.203,.07,.29,.042,side*.18);
    if (id === 'chef') for (const y of [.12, 0, -.12])
      add(chest, ball, ink, side*.09,y,.24,.028,.028,.019);
    if (id === 'capitano' || id === 'poliziotto')
      add(chest, box, gold, side*.22,.18,.149,.125,.043,.045,side*-.3);
    if (id === 'atleta') add(chest, box, ivory, side*.072,.123,.241,.043,.265,.022,side*-.55);
  }
  if (id === 'atleta') add(chest, barrel, gold, 0,0,.26,.071,.04,.071,0,Math.PI/2);
  if (id === 'pompiere' || id === 'aviatore')
    add(chest,barrel,id === 'pompiere' ? gold : ivory,0,id === 'pompiere' ? -.1 : .22,0,.314,.078,.254);
  if(look.outfit) {
    for(const s of [-1,1]) add(chest,ball,ivory,.074*s,.13,.217,.045,.122,.025,s*.55);
    for(let i=0;i<3;i++) add(chest,ball,gold,0,-.02-.08*i,.248,.021,.021,.022);
  }
  if(gear==='acc-sciarpa'){
    add(chest,barrel,red,0,.24,0,.32,.115,.25);
    add(scarf,ball,red,0,-.18,0,.074,.24,.036,-.23);
  }
  if(gear==='acc-occhiali-sole'){
    for(const s of [-1,1]) add(head,ball,ink,s*.18,0,.505,.162,.116,.032);
    add(head,ball,gold,0,.03,.51,.075,.016,.018);
  }
  if(gear==='acc-corona'){
    add(cap,barrel,gold,0,.38,0,.46,.14,.45);
    for(let i=0;i<9;i++) add(cap,ball,gold,.4*Math.sin(i*.698),.49,.4*Math.cos(i*.698),.066,.15,.066);
  } else if (look.hat || gear==='acc-cappello-paglia') {
    const col = hat === 'top' ? ink : hat === 'sun' && id === 'giardiniere' ? 0xe6b563
      : hat === 'sailor' || hat === 'nurse' || hat === 'chef' ? ivory : coat;
    if (hat === 'top' || hat === 'fedora' || hat === 'sun') {
      const r = hat === 'sun' ? 0.73 : 0.596;
      add(cap, barrel, col, 0, 0.361, 0, r, 0.069, r * 0.93, -0.069);
      add(cap, cone, col, 0, hat === 'top' ? 0.59 : 0.489, 0, 0.47, hat === 'top' ? 0.455 : 0.285, 0.442);
      add(cap, barrel, hat === 'sun' ? red : gold, 0, 0.434, 0, 0.465, 0.079, 0.44);
    } else if (hat === 'chef') {
      add(cap, barrel, ivory, 0, 0.436, 0, 0.49, 0.243, 0.465);
      for (let i = -1; i < 2; i++) add(cap, ball, ivory, i * 0.295, 0.615 - i*i*0.08, 0, 0.266, 0.26, 0.439);
    } else if (hat === 'band') {
      add(cap, barrel, gold, 0, 0.258, 0, 0.502, 0.095, 0.47);
    } else {
      add(cap, ball, col, 0, 0.34, 0, 0.551, 0.303, 0.489);
      add(cap, barrel, hat === 'hard' ? gold : ink, 0, 0.244, 0, 0.528, 0.063, 0.474);
      if (['cap','hard','sailor'].includes(hat))
        add(cap, ball, ink, 0, 0.234, 0.36, 0.415, 0.042, 0.287, 0, 0.1);
      add(cap, ball, hat === 'nurse' ? red : gold, 0, 0.397, 0.479, 0.085, 0.093, 0.031);
      if (hat === 'pilot' || hat === 'helmet')
        for (const s of [-1,1]) add(cap, ball, 0x326984, 0.182*s, 0.28, 0.463, 0.179, 0.104, 0.053);
    }
  }
  if (gear==='acc-ombrello' || (look.item !== 'empty' && look.item !== 'capeOnly')) {
    const hand = limbs[1].hand;
    const stick = (h: number) => add(hand, barrel, ink, 0.07, h/2 - 0.098, 0.093, 0.023, h, 0.023);
    if (prop === 'flag') for(let i=0;i<6;i++) {
      const row = Math.floor(i/3);
      add(hand,box,ink,.092+(i%3)*.097+row*.048,.36-row*.1,.093,.048,.101,.027);
    }
    if (prop === 'letter') for(const side of [-1,1])
      add(hand,box,red,.055+side*.075,-.036,.19,.175,.021,.022,side*.5);
    if (prop === 'camera') {
      add(hand,barrel,ink,.055,-.072,.22,.076,.05,.076,0,Math.PI/2);
      add(hand,ball,0x68d4de,.033,-.048,.25,.026,.026,.012);
    }
    if (prop === 'lens') add(hand,ball,0x84e1ed,.07,.32,.09,.135,.135,.026);
    if (prop === 'wand') for(const angle of [0,Math.PI/2])
      add(hand,box,gold,.07,.41,.12,.038,.227,.03,angle);
    if (prop === 'cup') for(const side of [-1,1])
      add(hand,hoop,gold,.052+side*.136,.17,.098,.064,.073,.06);
    if (prop === 'cake') add(hand,barrel,0xf37c98,.052,.194,.098,.131,.054,.131);
    if (prop === 'prop') add(hand,ball,gold,.058,.078,.2,.068,.068,.038);
    if (id === 'dottoressa' && prop === 'case') for(const angle of [0, Math.PI/2])
      add(hand,box,red,.055,-.072,.221,.053,.18,.02,angle);
    if (prop === 'parasol') {
      stick(1.02);
      add(hand,barrel,ivory,.07,.868,.093,.391,.038,.391);
      add(hand, cone, 0xf381a4, 0.07, 0.899, 0.093, 0.42, 0.19, 0.42);
      add(hand, ball, ivory, 0.07, 0.998, 0.093, 0.089, 0.052, 0.089);
    } else if (prop === 'wand' || prop === 'flag' || prop === 'flower') {
      stick(0.51);
      if (prop === 'flower') {
        for (let i=0;i<6;i++) add(hand, ball, red, 0.07+Math.sin(i*1.047)*0.094, 0.4+Math.cos(i*1.047)*0.094, 0.093, 0.068, 0.068, 0.04);
      } else if (prop === 'flag') add(hand, box, ivory, 0.213, 0.31, 0.093, 0.29, 0.2, 0.022);
      add(hand, ball, gold, 0.07, 0.41, 0.12, 0.054, 0.054, 0.054);
    } else if (['wheel','hose','lens','pan'].includes(prop)) {
      stick(0.36);
      add(hand, hoop, prop === 'hose' ? red : gold, 0.07, 0.32, 0.09, 0.154, 0.154, 0.155);
      if (prop === 'pan') add(hand, ball, ink, 0.07, 0.32, 0.09, 0.144, 0.144, 0.026);
    } else if (['case','camera','letter','brick','scroll'].includes(prop)) {
      add(hand, box, prop === 'brick' ? red : prop === 'case' || prop === 'camera' ? ink : ivory, 0.055, -0.075, 0.131, 0.332, 0.24, 0.1);
      add(hand, barrel, gold, 0.055, -0.072, 0.192, 0.066, 0.035, 0.066, 0, Math.PI/2);
    } else if (prop === 'cup' || prop === 'cake') {
      add(hand, cone, prop === 'cup' ? gold : ivory, 0.052, 0.139, 0.098, 0.14, 0.182, 0.14);
      add(hand, ball, prop === 'cup' ? gold : red, 0.052, 0.245, 0.098, 0.067, 0.056, 0.067);
    } else if (prop === 'bag') add(hand, ball, 0xb5804c, 0.076, -0.133, 0.117, 0.171, 0.214, 0.17);
    else if (prop === 'prop') add(hand, box, red, 0.058, 0.078, 0.16, 0.098, 0.444, 0.058, 0.65);
    else {
      add(hand, barrel, gold, 0.049, 0.037, 0.123, 0.163, 0.065, 0.163, 0, Math.PI/2);
      add(hand, ball, coat, 0.049, 0.037, 0.16, 0.085, 0.085, 0.016);
    }
  }

  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeight, 4));
  const mesh = new T.SkinnedMesh(geo, new T.MeshStandardMaterial({vertexColors:true, roughness:0.62}));
  if(lake){
    // add() lega ogni vertice a un solo osso con peso 1, anche nelle ombre.
    const rigid:T.Material['onBeforeCompile']=shader=>{
      shader.vertexShader=shader.vertexShader
        .replace('#include <skinbase_vertex>', 'mat4 rigidBone=bindMatrixInverse*getBoneMatrix(skinIndex.x)*bindMatrix;')
        .replace('#include <skinnormal_vertex>', 'objectNormal=mat3(rigidBone)*objectNormal;')
        .replace('#include <skinning_vertex>', 'transformed=(rigidBone*vec4(transformed,1.)).xyz;');
    };
    mesh.material.onBeforeCompile=rigid;
    mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    mesh.customDepthMaterial.onBeforeCompile=rigid;
  }
  mesh.add(root);
  mesh.bind(new T.Skeleton(bones));
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2.4);
  mesh.castShadow = mesh.receiveShadow = true;
  return { id, mesh, cheeks, cap, locks, root, fabric, scarf, head, eyes, pupils, brows, smile, chest, limbs, tempo, prop };
}
