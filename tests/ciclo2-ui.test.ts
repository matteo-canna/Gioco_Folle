import {expect,it,vi} from 'vitest';
import {newGame,own} from './helpers';
import {changesBetween} from '../src/ui/studio';
import {sites,projectArt} from '../src/ui/projectArt';
import {Projects3D} from '../src/ui/three/projects3d';
import {Terrain,dioramaData} from '../src/ui/three/diorama';
import {CITY_IDS,type ProjectState,type StageDef,type CampaignProgress} from '../src/contracts/cycle2';
import {journal,objective,simulation,archive,alternatives,outlook,specializationTree} from '../src/ui/journal';
import {createCharacter} from '../src/ui/three/characters3d';
import {CHARACTERS,defaultAppearance} from '../src/ui/characters';

vi.mock('../src/ui/motion',()=>({motionReduced:()=>false}));

it.each(CITY_IDS)('tre progetti, quattro stati, ripristino in 2D e 3D per %s',id=>{
  const ground=new Terrain(dioramaData(id)!);
  const art=new Projects3D();
  const projects=Object.keys(sites).filter(k=>k.startsWith(id+'-'));
  expect(projects).toHaveLength(3);
  const counts:number[]=[];
  for(const stage of [0,1,2,3,2,1,0]){
    const list:ProjectState[]=projects.map(key=>({id:key,boardId:id,stage,progress:stage*100,target:300,contributors:{},completed:stage===3}));
    art.update(list,ground);
    expect(art.mesh.count).toBeLessThan(256);
    counts.push(art.mesh.count);
    const s=Object.assign(newGame(),{projects:Object.fromEntries(list.map(x=>[x.id,x]))});
    expect(projectArt(s).match(/class="project-pin"/g)).toHaveLength(3);
  }
  expect(counts).toEqual([...counts].reverse());
  expect(new Set(counts).size).toBe(4);
  art.update([],ground);
  expect(art.mesh.count).toBe(0);
  art.dispose();
});

it('lo studio oscura le offerte segrete e distingue un cambio di proprietario',()=>{
  const a=newGame(),b=newGame();
  b.auction={spaceId:'periferia-2',highestBidder:0,highestBid:222,bidders:[0,1],turn:0,secret:true};
  expect(changesBetween(a,b)).toEqual([]);
  b.auction.secret=false;
  expect(changesBetween(a,b).join()).toContain('222');
  own(a,'periferia-2',0);
  own(b,'periferia-2',1);
  expect(changesBetween(a,b).join()).toContain('Anna → Bruno');
});

it('il diario rispetta prerequisiti e medaglie, senza modificare il profilo',()=>{
  const p:CampaignProgress={version:1,contentVersion:1,stages:{}};
  const d:StageDef={id:'lago-1',chapter:'lago',boardId:'lago',order:1,lesson:'rendite',setup:{seed:22},main:{kind:'win'},optional:[{kind:'survive'},{kind:'groups',count:1,when:'end'}],maxRounds:10,opponents:[],next:[],requires:[]};
  const html=journal([d],[{id:d.id,state:'locked',requires:['a'],medal:'none',optional:[false,false]}],p);
  expect(html).not.toContain('data-stage=');
  expect(html).toContain(objective(d.main));
  expect(p.stages).toEqual({});
  expect(archive([])+alternatives([],[],0)).toBe('');
  expect(specializationTree([])).toContain('city-pages');
  expect(simulation({choices:[],samples:50,horizonRounds:3,best:null},[])).toContain('50');
  expect(outlook({player:0,key:'',seed:42,samples:10,cash:100,bands:[{rounds:3,p10:20,p50:60,p90:180,deficit:.12}],certain:[],factors:[]})).toContain('12%');
});

it('venti pedine, abiti e accessori mantengono trasformazioni finite',()=>{
  expect(CHARACTERS).toHaveLength(20);
  for(const {id} of CHARACTERS)for(const accessory of ['acc-corona','acc-ombrello','acc-sciarpa']){
    const figure=createCharacter({...defaultAppearance(0),character:id,accessory,item:'cape',cape:true},.5);
    for(const pose of ['run','cheer','defeat','sit'] as const){
      figure.play(pose);
      figure.update(.016);
      figure.root.updateMatrixWorld(true);
      figure.root.traverse(o=>expect(o.matrixWorld.elements.every(Number.isFinite)).toBe(true));
    }
    figure.dispose();
  }
});
