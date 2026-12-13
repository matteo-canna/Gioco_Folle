import * as T from 'three';
import { artX, type Terrain, type DioramaData } from './diorama';

type Route = [number, number][];
// Pixel della griglia originale. I modelli in moto seguono le stesse curve tracciate sul suolo.
const paths: Record<string, Route[]> = {
  lago: [
    [[22,994],[151,987],[284,957],[375,938],[403,929]],
    [[639,996],[722,957],[744,862],[778,792],[862,744],[909,679],[915,626],[933,519]],
    [[95,765],[86,827],[143,870],[151,938],[151,987]],
    [[95,655],[160,581],[211,505],[239,397],[300,368]],
    [[428,330],[547,312],[632,317],[709,361],[811,404],[869,492],[916,570],[915,626]],
    [[548,925],[588,912],[680,849],[765,841]],
    [[409,32],[432,164],[506,261],[547,312]],
    [[632,317],[705,242],[729,161],[879,111]],
  ],
  alpi: [
    [[148,859],[229,845],[293,794],[344,743],[427,691],[464,663]],
    [[706,777],[758,835],[841,869],[960,858]],
    [[515,885],[383,893],[229,845],[94,876],[13,910]],
    [[570,875],[666,833],[706,777],[697,692],[640,650]],
    [[630,627],[675,612],[767,569],[836,506],[883,371],[968,326]],
    [[427,418],[490,435],[545,478],[575,582],[630,627],[640,650]],
    [[535,405],[645,409],[752,486],[767,569]],
    [[120,420],[217,360],[242,302],[156,239],[72,254]],
    [[120,420],[259,456],[330,416],[379,414]],
    [[330,416],[301,518],[337,639],[344,743]],
    [[464,663],[493,676],[530,672]],
    [[555,75],[469,112],[346,150],[294,176],[242,302]],
  ],
  venti: [
    [[225,688],[292,686],[350,696],[426,724],[482,744]],
    [[424,572],[524,563],[614,531],[690,491],[782,477],[854,507]],
    [[426,724],[418,638],[424,572],[334,520],[248,491],[194,523],[225,688]],
    [[350,696],[365,770],[416,833],[476,844]],
    [[524,563],[556,608],[629,629],[732,607],[831,648]],
    [[782,477],[730,389],[707,310],[721,221],[737,148]],
    [[248,491],[335,419],[495,396],[584,438],[614,531]],
  ],
};
export function streets(id: string) {
  return paths[id].map(path => new T.CatmullRomCurve3(path.map(([x, z]) => new T.Vector3(artX(x), 0, artX(z)))));
}

// Ricongiunge i tratti del torrente che nel rilievo originale erano nascosti da
// ponti, alberi e illustrazioni. La maschera appartiene solo alla scena corrente.
export function alpineRiver(t: Terrain) {
  const river: Route = [[145,0],[187,47],[203,114],[237,151],[294,176],[338,214],
    [383,258],[398,321],[412,370],[404,417],[421,455],[451,491],[433,533],[481,577],
    [541,630],[609,676],[637,744],[624,797],[583,844],[542,878],[516,939],[480,983],[453,1024]];
  const path = new T.CatmullRomCurve3(river.map(([x,z]) => new T.Vector3(x,0,z)));
  for (const [k,p] of path.getPoints(410).entries()) {
    const radius = 2.95 + 0.6*Math.sin(k*0.19);
    const x = p.x / 1024 * (t.n-1), z = p.z / 1024 * (t.n-1);
    for (let i=Math.floor(z-radius); i<=z+radius; i++) {
      if (i<0 || i>=t.n) continue;
      for (let j=Math.floor(x-radius); j<=x+radius; j++) {
        if ((i-z)**2 + (j-x)**2 < radius**2) t.w[i*t.n+j] = 1;
      }
    }
  }
}

const groves: Record<string,Route> = {
  lago: [[640,160],[797,195],[245,528],[822,718],[572,85],[772,427],[397,274]],
  alpi: [[196,123],[64,184],[277,315],[294,438],[109,625],[152,723],[745,99],[814,294],[897,594],[734,672],[332,957],[815,944],[870,175],[490,302]],
  venti: [[388,359],[177,573],[356,547],[665,377],[394,809],[535,473],[791,493],[529,357],[265,603]],
};

// Riutilizza gli stessi materiali delle piante della mappa. Le nuove chiome
// finiscono nei gruppi statici e nella mappa delle ombre di contatto.
export function woodland(t: Terrain, id: string, roads: T.CatmullRomCurve3[], data: DioramaData) {
  const trees = data.trees.slice();
  const routes = roads.flatMap(road => road.getPoints(60));
  for (const [index,[cx,cz]] of groves[id].entries()) {
    const total = id === 'alpi' ? 13 : 7;
    for (let i=0;i<total;i++) {
      const angle = 2.4*i + index*0.7;
      const r = 18 * Math.sqrt(i);
      const x = artX(cx + r*Math.cos(angle)), z = artX(cz + r*Math.sin(angle));
      if (t.isWater(x,z) || t.heightAt(x,z)<(t.level ?? -1)+0.04) continue;
      if (routes.some(p => (p.x-x)**2 + (p.z-z)**2 < 0.037)) continue;
      if (trees.some(([a,b]) => (x-a)**2+(z-b)**2 < 0.016)) continue;
      if (data.houses.some(([a,b,w,d]) => Math.abs(a-x)<w/2+0.12 && Math.abs(z-b)<d/2+0.12)) continue;
      trees.push([x,z,0.64+0.49*(Math.sin(i*37)+1)/2, ['#206745','#39784d','#296245'][i%3]]);
    }
  }
  return {...data,trees};
}

// Blocchi di granito e calcare, filari e recinzioni che seguono la quota del suolo.
export function scenery(t: Terrain, id: string, roads: T.CatmullRomCurve3[]) {
  const group = new T.Group();
  const bank = new T.DodecahedronGeometry(1,0);
  const wood = new T.BoxGeometry();
  const materials = [0x989383,0xb5b0a1,0x807d72,0x765633,0xb89259,0x49814c,0x648735].map(color =>
    new T.MeshStandardMaterial({color,roughness:0.94,flatShading:true}));
  const place = (geo:T.BufferGeometry, mat:number, x:number,y:number,z:number, w:number,h:number,d:number) => {
    const mesh = new T.Mesh(geo,materials[mat]);
    mesh.scale.set(w,h,d);
    mesh.position.set(x,y,z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const n = t.n;
  const routes = roads.flatMap(road => road.getPoints(50));
  for (let i=1;i<n-1;i++) for (let j=1;j<n-1;j++) {
    const k = n*i+j;
    if (t.w[k]) continue;
    const alpine = id === 'alpi';
    const peak = alpine && t.h[k]>0.75;
    const shore = t.w[k+1] || t.w[k-1] || t.w[k+n] || t.w[k-n];
    if (!(peak && k%46===0 || shore && k%9===0)) continue;
    const x = j*9/(n-1)-4.5, z = i*9/(n-1)-4.5;
    if (routes.some(p => (p.x-x)**2+(p.z-z)**2<0.043)) continue;
    const r = (peak ? 0.085 : 0.024)*(1.25+0.53*Math.cos(k));
    const rock = place(bank, (i+j)%3, x,t.h[k]-0.008,z, r*1.6,r*0.9,r);
    rock.rotation.set(0.27*Math.sin(i),k,0.38*Math.cos(j));
  }
  const rail = (a:T.Vector3,b:T.Vector3) => {
    const center = a.clone().lerp(b,0.5);
    place(wood,4,center.x,center.y,center.z,0.014,0.018,a.distanceTo(b)).lookAt(b);
  };
  const rows: Route = id === 'alpi' ? [[128,772],[391,760],[661,165]] :
    id === 'venti' ? [[426,454],[529,482],[352,620],[596,342]] : [[661,216],[812,523],[205,586]];
  for (const [cx,cz] of rows) {
    const fence = id === 'alpi';
    for (let row=0; row<(fence ? 1 : 5); row++) {
      let last:T.Vector3 | undefined;
      for (let j=0;j<=8;j++) {
        const x = artX(cx+(j-4)*(fence ? 14 : 9)+row*4);
        const z = artX(cz+(row-2)*12-(j-4)*3);
        if (t.isWater(x,z) || routes.some(p => (p.x-x)**2+(p.z-z)**2<0.029)) { last=undefined; continue; }
        const y = t.heightAt(x,z);
        const p = new T.Vector3(x,y+0.072,z);
        if (fence || j%4===0) place(wood,3,x,y+0.049,z,0.022,0.12,0.022);
        if (!fence) place(bank,5+row%2,x,y+0.05,z,0.05,0.043,0.036);
        if (last && fence) rail(last,p);
        last = p;
      }
    }
  }
  return group;
}

export function paintLand(t: Terrain, id: string, roads: T.CatmullRomCurve3[]) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  const pixels = g.createImageData(1024, 1024);
  const a = pixels.data;
  const alpine = id === 'alpi', island = id === 'venti';
  let seed = 375;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  // Strati di prato, sabbia, pietra e neve, con grana fine e variazioni a scala di campo.
  const grass = alpine ? [115,170,77] : island ? [127,175,69] : [127,178,81];
  const sand = [245,216,156], snow = [236,246,255], rock = [135,142,148], bed = [17,126,161];
  const n = t.n;
  for (let y = 0; y < 1024; y++) {
    for (let x = 0; x < 1024; x++) {
      const row = Math.min(n-2, Math.floor(y / 1024 * (n-1)));
      const col = Math.min(n-2, Math.floor(x / 1024 * (n-1)));
      const i = row*n+col;
      const h = t.heightAt(artX(x),artX(y));
      const slope = Math.hypot(t.h[i+1]-t.h[i], t.h[i+n]-t.h[i]);
      const noise = Math.sin(x * 0.038 + Math.sin(y * 0.045)) * Math.cos(y * 0.029) * 9 +
        Math.sin(x * 0.084 - y * 0.15) * 3 + Math.sin((x+y) * 0.012) * 13 + (rand()-0.5)*19 +
        Math.sin(x*0.018+y*0.021+Math.sin(y*0.017))*8;
      const height = h + noise * 0.0016;
      const bank = t.level !== null ? 1 - T.MathUtils.smoothstep(height - t.level, 0.005, island ? 0.19 : 0.064) : 0;
      const rocks = T.MathUtils.smoothstep(slope + h * 0.035, alpine ? 0.037 : 0.046, 0.096);
      const ice = alpine ? T.MathUtils.smoothstep(height, 0.75, 1.12) : 0;
      const wet = t.level !== null ? 1 - T.MathUtils.smoothstep(h - t.level, -0.07, 0.001) : t.w[i];
      const j = (y*1024+x)*4;
      for (let ch = 0; ch < 3; ch++) {
        const base = T.MathUtils.lerp(grass[ch], sand[ch], bank);
        const ridge = T.MathUtils.lerp(T.MathUtils.lerp(base, rock[ch], rocks), snow[ch], ice);
        a[j+ch] = T.MathUtils.lerp(ridge, bed[ch], wet) + noise;
      }
      a[j+3] = 255;
    }
  }
  g.putImageData(pixels, 0, 0);
  for (let i=0; i<4800; i++) {
    const x = rand()*1024, y = rand()*1024;
    if (t.isWater(artX(x),artX(y))) continue;
    g.fillStyle = ['#30503033','#e6e9a366','#fffcce8c','#fff0a155'][i%4];
    g.fillRect(x,y,1+rand()*2.9,1+rand()*1.5);
  }
  g.lineJoin = g.lineCap = 'round';
  for (const [width, color] of [[22,'#674b314a'],[19,'#af885e'],[16,'#e3bf86'],[12,'#ebd39f']] as const) {
    roads.forEach((road,i) => {
      g.lineWidth = width*(i === 0 ? 1.15 : i === 1 ? 0.79 : 0.55);
      g.strokeStyle = color;
      g.beginPath();
      for (const pt of road.getPoints(90)) g.lineTo((pt.x+4.5)*1024/9, (pt.z+4.5)*1024/9);
      g.stroke();
    });
  }
  if (alpine) {
    for (const [width, color] of [[16,'#514239'],[11,'#aa8d64'],[7,'#493f3b']] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(592,330);
      g.lineTo(792,78);
      g.stroke();
    }
  }
  if (island) {
    // Le vasche terrazzate delle saline nella parte bassa dell'isola.
    g.save();
    g.translate(313,782);
    g.rotate(0.31);
    g.fillStyle = '#e5c294';
    g.fillRect(-57,-35,114,70);
    for (let i=0; i<6; i++) {
      g.fillStyle = ['#89c2c2','#a5dce1','#f5e4d7','#72b7bc','#92d5db','#d4e4dc'][i];
      g.fillRect(-54+i%3*37,-32+Math.floor(i/3)*34,34,30);
    }
    g.restore();
    g.translate(495,396);
    for (let i=0;i<8;i++) {
      g.rotate(Math.PI/4);
      g.fillStyle = i%2 ? '#fbd989' : '#f9edc3';
      g.beginPath(); g.moveTo(-9,0); g.lineTo(0,i%2 ? 31 : 48); g.lineTo(9,0); g.fill();
      g.fillStyle = '#bf7541';
      g.beginPath(); g.moveTo(0,0); g.lineTo(0,i%2 ? 31 : 48); g.lineTo(9,0); g.fill();
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function streetLife(t: Terrain, roads: T.CatmullRomCurve3[], lights: T.Material) {
  const cube = new T.BoxGeometry();
  const globe = new T.SphereGeometry(1, 8, 6);
  const materials = new Map<number,T.Material>();
  function part(obj:T.Group, color:number|T.Material, x:number,y:number,z:number,w:number,h:number,d:number, oval=false) {
    if (typeof color === 'number' && !materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color}));
    const m = new T.Mesh(oval ? globe : cube, typeof color === 'number' ? materials.get(color)! : color);
    m.position.set(x,y,z);
    m.scale.set(w,h,d);
    m.castShadow = true;
    obj.add(m);
    return m;
  }
  const posts = new T.Group();
  const positions: [number, number][] = [];
  for (const road of roads.slice(0,5)) {
    for (const u of [0.19,0.72]) {
      const v = road.getPointAt(u);
      const dir = road.getTangentAt(u);
      const x = v.x-dir.z*0.135, z = v.z+dir.x*0.135;
      if (t.isWater(x,z)) continue;
      const y = t.heightAt(x,z);
      positions.push([x,z]);
      part(posts,0x243945,x,y+0.096,z,0.017,0.205,0.017);
      part(posts,lights,x,y+0.2,z,0.043,0.056,0.043);
      part(posts,0x293a47,x,y+0.239,z,0.064,0.024,0.064);
    }
  }
  const actors = [0xe14a23,0xffcb43,0x0b909e,0xc7314d,0x3852b3].map((color,i) => {
    const obj = new T.Group();
    const car = i === 0;
    const road = roads[car ? 0 : i < 4 ? 1 : 2];
    const legs: T.Mesh[] = [];
    if (car) {
      part(obj,color,0,0.058,0,0.117,0.064,0.218);
      part(obj,0x25445d,0,0.102,-0.01,0.099,0.036,0.122);
      part(obj,0xfff4d0,0,0.127,-0.01,0.11,0.021,0.132);
      for (const s of [-1,1]) {
        for (const z of [-0.067,0.067]) part(obj,0x263244,s*0.055,0.032,z,0.013,0.032,0.032,true);
        part(obj,lights,s*0.035,0.057,0.11,0.024,0.022,0.011);
      }
    } else {
      part(obj,color,0,0.097,0,0.061,0.07,0.041);
      part(obj,0xffb387,0,0.154,0,0.032,0.034,0.032,true);
      part(obj,0x492e28,0,0.177,-0.005,0.034,0.022,0.034,true);
      for (const s of [-1,1]) legs.push(part(obj,0x26405b,s*0.016,0.037,0,0.021,0.069,0.023));
    }
    const p = new T.Vector3(), dir = new T.Vector3();
    // Trova il tratto continuo più lungo sulla corsia effettiva, prima di animare.
    const side=car ? .042 : [.052,-.052,.052,-.052][i-1];
    let start=0,end=0,run=0;
    for(let j=0;j<=384;j++){
      road.getPointAt(j/384,p);
      road.getTangentAt(j/384,dir);
      const x=p.x+dir.z*side,z=p.z-dir.x*side;
      if(t.isWater(x,z)||t.heightAt(x,z)<(t.level??-1))run=j+1;
      else if(j-run>end-start){start=run;end=j;}
    }
    const step = (time:number) => {
      // Due passeggiate parallele con una pausa al termine di ogni tratta.
      const clock=time+(i===3||i===2?5.4:i*2.7);
      const cycle=clock%23;
      const phase=car ? time*.38 : (Math.floor(clock/23)+Math.min(1,cycle/19))*Math.PI;
      const u = (start+(end-start)*(0.5-Math.cos(phase)*.485))/384;
      road.getPointAt(u,p);
      road.getTangentAt(u,dir);

      const x = p.x + dir.z*side, z = p.z - dir.x*side;
      if(t.isWater(x,z)) return;
      const y = t.heightAt(x,z);
      const ahead = t.heightAt(x+0.075*dir.x,z+0.075*dir.z);
      const sign = Math.sin(phase) < 0 ? -1 : 1;
      obj.position.set(x,y+0.009,z);
      obj.rotation.set(car ? -sign*Math.atan2(ahead-y,0.075) : 0,Math.atan2(dir.x*sign,dir.z*sign),0,'YXZ');
      legs.forEach((m,j) => m.rotation.x = Math.sin(11*time+i)*(j ? 0.58 : -0.58)*Math.abs(Math.sin(phase)));
    };
    step(0);
    return {obj,step};
  });
  return {posts,positions,actors};
}
