import {LakeProperties} from './lake/properties';
import {lakePrefs} from '../lakePrefs';
import {FrameGate} from './lake/timing';
import {LakeFaces} from './lake/faces';
import {LakeShadows} from './lake/shadows';
import {LakeMeter} from './lake/meter';
import { major, route, travelMs } from '../movePath';
import { Projects3D } from './projects3d';
import { visibleProjects } from '../projectArt';
import { sites } from '../projectArt';
import { artX } from './diorama';
import { Kiosks } from './kiosks';
import { DistrictScene } from './fair';
import { Weather, weatherFor } from './weather';
import type { Climate, Finish } from '../expedition';
// Tabellone 3D: caselle, pedine animate, case e camera che segue la pedina in movimento.
import * as THREE from 'three';
import { board, cards, currentBoard } from '../../data';
import { completeGroups, sharesOf, type GameState } from '../../engine';
import { tokenScale, tokenSlot } from '../tokenLayout';
import { appearanceOf, playerColor, playerMarks } from '../characters';
import { createCharacter } from './characters3d';
import { CHARACTER_HEIGHT, HOP_SECONDS, boardSide, boardSize, restYaw, spaceCenter, textRotation, turnTowards } from './layout';
import { DICE_SECONDS, Dice3D } from './dice3d';
import { CameraRig, type Shot, type CameraMode } from './camera';
export type { CameraMode } from './camera';
import {festival,season,lightning} from './lake/life';
import { LakeBudget,LakeDetail,LakeRims } from './lake/performance';
import { LakeStudio } from './lake/studio';
import { Lake } from './lake/lake';
import type { Coast } from './coast';
import { buildBoard, tileEdges } from './tiles';
import { makeLandmark, makeMarker, makeOwnerFlag, makeShareBadges, reactionFor, type TokenView } from './pieces';
import { City, houseStyle, makeHotel, makeHouse, skyAt, SKY_STEPS, type SkyMode } from './city';
import { BurstFX } from './effects';
import { disposeObjectTree } from './dispose';
import { getStudioEnvMap } from './materials';
import { motionReduced } from '../motion';
import { spaceName, t, tn } from '../../i18n';
import { deviceInfo, FrameWatch, QUALITY_SETTINGS, resolveQuality, type Quality, type QualityLevel } from '../quality';

export class Board3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  sourceAt(index:number) {
    const p=this.camera.worldToLocal(spaceCenter(index));
    return {x:p.x,z:-p.z};
  }
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 140);
  private tiles: THREE.Mesh[] = [];
  onFestival?:()=>void;
  private lake?: Lake;
  private meter?:LakeMeter;
  private baked?:LakeShadows;
  private faces?:LakeFaces;
  private rims?:LakeRims;
  private readonly seats=new Int16Array(board.spaces.length);
  private readonly neighbours=new Int16Array(board.spaces.length);
  private readonly pointer=new THREE.Vector2();
  private readonly route=new Int16Array(board.spaces.length);
  private readonly noDice:THREE.Object3D[]=[];
  private coast!: Coast;
  private edges!: ReturnType<typeof tileEdges>;
  private night = 0;
  private buildings: THREE.Group[] = [];
  private properties?:LakeProperties;
  private tokens: TokenView[] = [];
  // numero di giocatori della partita mostrata: decide dove stanno le pedine nella casella
  private playerCount = 0;
  private raycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();
  private rig = new CameraRig(this.camera, boardSide() / 11);
  private weather = new Weather(this.scene, currentBoard());
  private finish!: (style: Finish) => void;
  private shot: (Shot & { duration: number; subject: THREE.Object3D | null }) | null = null;
  private focusPlayer = 0;
  private projects = new Projects3D();
  private shops = new Kiosks();
  private fair = new DistrictScene();
  private eventFlag = document.createElement('span');
  private eventAnchor = new THREE.Vector3();

  private updateEvent(state: GameState) {
    const event = state.event;
    this.eventFlag.hidden = true;
    if (!event) return this.fair.show();
    const affected = board.spaces.flatMap((s, i) => s.type === 'property' && s.group === event.group ? [i] : []);
    if (!affected.length) return this.fair.show();
    const index = affected[Math.floor(affected.length/2)];
    const stage = this.fair.root;
    stage.rotation.y = textRotation(index);
    stage.position.copy(this.tiles[index].position).setY(-0.04);
    stage.translateZ(0.86);
    this.fair.show(event.id);
    this.eventAnchor.copy(stage.position).setY(0.79);
    this.eventFlag.textContent = t(`event.${event.id}`, { group: event.group });
    this.eventFlag.className = 'district-flag ev-' + event.id;
    this.eventFlag.hidden = false;
  }

  private projectEvent() {
    if (this.eventFlag.hidden) return;
    const p = this.tagPoint.copy(this.eventAnchor).project(this.camera);
    const visible = !this.busy && p.z <= 1 && p.z >= -1 && Math.abs(p.x)<0.88 && Math.abs(p.y)<0.86;
    this.eventFlag.style.visibility = visible ? 'visible' : 'hidden';
    if (!visible) return;
    const {clientWidth:w,clientHeight:h} = this.renderer.domElement;
    this.eventFlag.style.transform = `translate(${(1+p.x)*w/2}px,${(1-p.y)*h/2}px) translate(-50%, -100%)`;
  }

  setStyle({climate,finish}: {climate: Climate; finish: Finish}): void {
    this.weather.mode = climate;
    this.finish(finish);
    this.wake();
  }
  onEnvironment?: (env:import('../../contracts/cycle2').AudioEnvironment)=>void;
  private nextMix=0;
  private lastDecision=-Infinity;
  private majorCue = false;
  private lead = new THREE.Object3D();
  private focalPoint = new THREE.Vector3();
  private lastStep = -1;
  private stepUntil = 0;
  private arrived = false;
  private frameShot(kind: Shot['kind'], subject: THREE.Object3D | null, duration: number) {
    if(this.lake && this.shot?.kind==='exit' && kind!=='victory')return;
    if (!this.lake && !this.majorCue && kind !== 'intro' && kind !== 'victory') return;
    if ((this.lake&&!lakePrefs.camera) || this.cameraMode !== 'follow' || this.reduceMotion || this.rig.moved || !Number.isFinite(this.speed)) return;
    this.shot = { kind, subject, duration: kind === 'auction' || kind === 'duel' ? duration * 1.25 : duration, lake:!!this.lake, progress: 0 };
  }
  private selected: string | null = null;
  private resizeObserver: ResizeObserver;
  private frame = 0;
  private slowFrames = 0;
  private lowResolution = false;
  private dirty = true;
  // a scena ferma si smette di disegnare (la scheda grafica si riposa) fino al prossimo cambiamento
  private sleeping = false;
  private stillFor = 0;
  private skyMoving = false;
  private busy = false;
  private dice!: Dice3D;
  // velocità delle animazioni: 1 normale, 2 doppia; Infinity = istantanea (niente animazioni)
  speed = 1;
  // qualità grafica: la scelta delle impostazioni e il gradino che si sta usando
  private qualityChoice: Quality = 'auto';
  private level: QualityLevel = resolveQuality('auto', deviceInfo());
  private watch = new FrameWatch();
  // vero quando "automatica" ha abbassato la qualità da sola (per dirlo nelle impostazioni)
  lowered = false;
  onQualityChange: ((level: QualityLevel, lowered: boolean) => void) | null = null;
  celebrateLake(){
    if(!this.lake || this.winner===null || this.reduceMotion || !Number.isFinite(this.speed))return;
    this.lake.skip();
    this.lake.celebrate();
    this.frameShot('victory',this.tokens[this.winner]?.mesh??null,6);
    this.wake();
  }
  get quality(): Quality {
    return this.qualityChoice;
  }
  set quality(q: Quality) {
    if(q==='ultra' && !this.lake)q='auto';
    if(this.lake)this.lake.ultra=q==='ultra';
    this.budget=new LakeBudget();
    this.qualityChoice = q;
    this.lowered = false;
    this.level = resolveQuality(q, deviceInfo());
    this.watch.reset();
    this.lowResolution=false;
    this.slowFrames=0;
    this.applyQuality();
    this.wake();
  }
  get qualityLevel(): QualityLevel {
    return this.level;
  }
  private marker!: THREE.Object3D;
  private currentPlayer = 0;
  private winner: number | null = null;
  private celebratedWinner: number | null = null;
  // cielo: fase attuale (0 giorno, 1 tramonto, 2 notte, 3 alba) e fase verso cui si va
  private skyColor = new THREE.Color(0xb9dcf2);
  private fog = new THREE.FogExp2(0xb9dcf2, 0.0085);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x6f7f6e, 1.4);
  private sun = new THREE.DirectionalLight(0xfffaf0, 2.3);
  private bounce = new THREE.Color(currentBoard()==='alpi'?0xc6deff:currentBoard()==='venti'?0x71ebd7:0xffc686);
  private rim = new THREE.DirectionalLight(0xc8e4ff, 0.55);
  private pendingDraw: {deck:'sorte'|'quartiere',id:string} | null = null;
  private city = new City(currentBoard());
  private fx = new BurstFX();
  private popAnims: { obj: THREE.Object3D; t: number; layers?: THREE.Object3D[] }[] = [];
  private detail=new LakeDetail();
  private budget=new LakeBudget();
  private shadowAge=1;
  private studio?:LakeStudio;
  // La firma sonora del personaggio, solo nei momenti importanti e con il volume scelto per il Lago.
  private voice(seat: number, view: TokenView) {
    const player = this.lastState?.players[seat];
    if (!player || !Number.isFinite(this.speed) || this.lake && !lakePrefs.characters) return;
    void import('../characterSounds').then((m) => m.playCharacterSound(appearanceOf(player).character, this.sourceAt(view.shownPosition)), () => undefined);
  }
  private salute?:{from:number;to:number;start:number};
  private beforeStudio?:{phase:number;weather:Climate};
  private skyPhase = -1;
  private skyTarget = 0;
  private sky: SkyMode = 'cycle';
  get skyMode(): SkyMode {
    return this.sky;
  }
  set skyMode(mode: SkyMode) {
    this.sky = mode;
    this.wake();
  }
  private round = 1;
  private tokensKey = '';
  private lastState: GameState | null = null;
  // letto a ogni fotogramma: la scelta nelle impostazioni vale subito
  private get reduceMotion(): boolean {
    return motionReduced();
  }
  private camMode: CameraMode = 'follow';
  get cameraMode(): CameraMode {
    return this.camMode;
  }
  set cameraMode(mode: CameraMode) {
    if (mode !== 'follow') this.shot = null;
    this.camMode = mode;
    this.syncReset();
    this.wake();
  }
  // chiamata a ogni salto completato (per il suono)
  onHop: (() => void) | null = null;

  constructor(
    private container: HTMLElement,
    private onSpaceClick: (spaceId: string) => void,
    private onBusyChange: (busy: boolean) => void,
    // chiamata se il browser spegne la grafica (per esempio con poca memoria): la scena va ricreata
    private onLost: () => void = () => {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: currentBoard()!=='lago' || window.devicePixelRatio<1.8, powerPreference:currentBoard()==='lago'?'high-performance':'default' });
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // colori da pellicola
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    container.appendChild(this.renderer.domElement);

    this.buildScene();
    this.applyQuality();
    this.dice = new Dice3D(this.scene,currentBoard()==='lago');
    if(this.lake)this.renderer.compile(this.dice.diceObjects[0],this.camera,this.scene);
    this.marker = makeMarker();
    this.scene.add(this.marker);

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
      this.wake();
    });
    this.resizeObserver.observe(container);
    const dock = this.phoneDock();
    if (dock) this.resizeObserver.observe(dock);
    this.resize();
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerCancel);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    // cartellino della casella e pulsante per tornare alla vista proposta, sopra la scena
    this.tag.className = 'space-tag';
    this.tag.hidden = true;
    this.tag.setAttribute('aria-hidden', 'true');
    this.resetBtn.type = 'button';
    this.resetBtn.className = 'view3d-reset';
    this.resetBtn.hidden = true;
    this.resetBtn.addEventListener('click', () => this.resetView());
    this.eventFlag.hidden = true;
    this.eventFlag.setAttribute('aria-hidden','true');
    container.append(this.tag, this.resetBtn, this.eventFlag);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    if(this.lake)document.addEventListener('visibilitychange',this.visibility);
    this.loop();
  }

  // ---------- costruzione della scena ----------

  private buildScene(): void {
    this.scene.background = this.skyColor;
    this.scene.fog = this.fog;
    this.scene.environmentIntensity = 0.55;

    this.scene.add(this.hemi);
    const sun = this.sun;
    sun.position.set(6, 12, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(QUALITY_SETTINGS.alta.shadowMap, QUALITY_SETTINGS.alta.shadowMap);
    const sc = sun.shadow.camera;
    sun.shadow.bias = -0.00023;
    sun.shadow.normalBias = 0.009;
    sc.left = sc.bottom = -9.5;
    sc.right = sc.top = 9.5;
    sc.near = 1;
    sc.far = 38;
    this.scene.add(sun);

    // Controluce delicata (senza ombre) per staccare i profili di case e pedine
    this.rim.position.set(-9, 7, -8);
    this.scene.add(this.rim);

    // le decorazioni sono disegnate per il centro del tabellone grande: si riducono con lui
    this.city.group.scale.setScalar((boardSide() - 2) / 9);
    this.city.group.add(this.projects.mesh);
    this.scene.add(this.city.group,this.fair.root,this.shops.mesh);
    this.scene.add(this.fx.group);

    const { tiles, buildings, coast, finish } = buildBoard(this.scene, this.renderer);
    this.coast = coast;
    this.finish = finish;
    this.edges = tileEdges(tiles);
    this.tiles = tiles;
    if(currentBoard()==='lago'){
      this.lake=new Lake(this.scene,tiles);
      this.properties=new LakeProperties(this.scene,buildings);
      this.baked=new LakeShadows(this.city.group,this.scene);
      if(import.meta.env.MODE==='desktop'){
        void this.lake.loadDesktop(this.city,casters=>{
          this.baked?.addLandmarks(casters);
          this.wake();
        });
      }
      this.rims=new LakeRims(tiles);
      this.scene.add(this.rims.mesh);
      if(this.renderer.capabilities.maxTextures>=8){
        try {
          this.faces=new LakeFaces(tiles,this.rims.mesh);
          this.scene.add(this.faces.mesh);
          // Bordo e stampa sono già disegnati per istanze. Le caselle
          // individuali servono al puntatore, i figli (contorni) alla camera.
          for(const tile of tiles)tile.layers.set(28);
          this.raycaster.layers.enable(28);
        }catch{/* Il disegno per singola casella resta disponibile se il canvas non è leggibile. */}
      }
      this.meter=new LakeMeter(this.renderer,()=>this.wake());
    }
    this.buildings = buildings;
  }

  // ---------- dadi 3D ----------

  // Fa cadere e rotolare i dadi vicino alla pedina, fermandoli sul risultato del motore.
  showDice(values: [number, number], playerId: number): void {
    this.wake();
    this.setHovered(null);
    const token = this.tokens[playerId]?.mesh;
    const at = token ? token.position.clone().setY(0) : new THREE.Vector3();
    const fast = this.reduceMotion || !Number.isFinite(this.speed);
    this.shot = null;
    if(this.lake && !fast && token && (this.lastState?.players[playerId].inJail || values[0]===values[1]))
      this.frameShot('portrait',token,.32);
    this.dice.roll(values, at, this.clock.elapsedTime + (fast ? 2 : DICE_SECONDS / this.speed + 2.2));
    if (fast) this.dice.finish();
  }

  // Salta le animazioni in corso: dadi fermi sul risultato e pedine già arrivate.
  skip(): void {
    this.lake?.skip();
    this.stepUntil = 0;
    this.shot = null;
    this.popAnims.forEach(a => {
      a.obj.scale.setScalar(1);
      a.layers?.forEach(part=>part.visible=true);
    });
    if(this.properties && this.popAnims.length)this.properties.dirty=true;
    this.popAnims.length = 0;
    this.wake();
    this.dice.finish();
    this.pendingDraw = null;
    this.city.updateDraws(0, true);
    for (const t of this.tokens) {
      const last = t.queue.at(-1);
      if (!last) continue;
      t.mesh.position.copy(last.to).setY(0);
      t.queue = [];
      t.hopTime = 0;
    }
  }

  get isBusy(): boolean {
    return this.busy || this.dice.rolling || this.tokens.some(t => t.queue.length > 0);
  }

  private tokenRest(playerId: number, index: number): THREE.Vector3 {
    const slot = tokenSlot(playerId, this.playerCount);
    return spaceCenter(index).add(new THREE.Vector3(slot.x, 0, slot.z));
  }

  // ---------- aggiornamento dallo stato del motore ----------

  update(state: GameState, selected: string | null): void {
    this.majorCue = major(state);
    this.wake();
    // crea le pedine alla prima chiamata (o se cambia la partita)
    const key = this.lake && state===this.lastState ? this.tokensKey : JSON.stringify(state.players.map((p) => appearanceOf(p)));
    if (key !== this.tokensKey) {
      this.tokensKey = key;
      for (const t of this.tokens) {
        this.scene.remove(t.mesh);
        t.character.dispose();
      }
      this.playerCount = state.players.length;
      this.tokens = state.players.map((p) => this.createTokenView(state, p.id));
      if(this.lake)this.fx.prepare(this.renderer,this.camera,this.scene);
      this.lastState = null;
    }
    const prev = this.lastState;
    if(prev?.trade && !state.trade && state.log.slice(-3).some(row=>typeof row!=='string' && row.k==='log.accepts')){
      this.salute={from:prev.trade.from,to:prev.trade.to,start:this.clock.elapsedTime};
    }
    if (prev && prev !== state && !this.reduceMotion && Number.isFinite(this.speed)) {
      for (const deck of ['sorte', 'quartiere'] as const) {
        if (prev.decks[deck][0] !== state.decks[deck][0]) this.pendingDraw = {deck,id:prev.decks[deck][0]};
      }
    }
    if (!prev && state.round === 1 && state.phase !== 'gameOver') this.frameShot('intro',this.lake?this.tokens[0]?.mesh??null:null,this.lake?5.6:1.35);
    if(this.lake && prev && prev!==state && this.shot?.kind==='intro') this.shot=null;
    if(prev && !this.shot && !this.cinema && this.clock.elapsedTime-this.lastDecision>3){
      const prior=visibleProjects(prev);
      const built=visibleProjects(state).find(p=>p.stage>(prior.find(x=>x.id===p.id)?.stage??0));
      if(built){
        const [x,z]=sites[built.id];
        const target=new THREE.Object3D();
        target.position.set(artX(x),0,artX(z)).multiplyScalar(this.city.group.scale.x);
        this.frameShot('build',target,1.6);
      }
      const auction=state.auction;
      if(auction && !auction.secret && auction.highestBidder!==prev.auction?.highestBidder && (auction.bids??0)>=2){
        const lot=this.tiles.find(m=>m.userData.spaceId===auction.spaceId);
        if(lot)this.frameShot('auction',lot,1.15);
      }else if(state.trade && !prev.trade){
        const {from,to}=state.trade;
        const center=new THREE.Object3D();
        const a=this.tokens[from].mesh.position,b=this.tokens[to].mesh.position;
        center.position.lerpVectors(a,b,.5);
        if(a.distanceTo(b)<4)this.frameShot('duel',center,1.45);
      }
      if(this.shot)this.lastDecision=this.clock.elapsedTime;
    }
    this.lastState = state;
    this.updateEvent(state);
    this.fillTag();

    state.players.forEach((p, i) => {
      const view = this.tokens[i];
      if (p.bankrupt && !view.wasBankrupt) {
        // il personaggio cade a terra e poi sparisce
        view.wasBankrupt = true;
        if (!this.reduceMotion && (!this.lake || Number.isFinite(this.speed))) {
          if(this.lake)this.frameShot('exit',view.mesh,1.8);
          if(this.lake)view.character.setBase('defeat',0,true);
          view.character.play('defeat');
          view.hideAt = this.clock.elapsedTime + (this.lake?1.8/this.speed:2);
        } else view.mesh.visible = false;
      }
      view.inJail = p.inJail;
      const reaction = prev && prev !== state ? reactionFor(prev, state, p.id) : null;
      if (reaction) {
        view.pendingReaction = reaction;
        if(this.lake && prev?.players[i]){
          const gain=p.money-prev.players[i].money;
          const hotel=reaction==='build' && Object.entries(state.ownership).some(([id,o])=>
            o.owner===i && o.houses===5 && prev.ownership[id]?.houses!==5);
          const ctx={board,cards};
          const district=reaction==='cheer' && completeGroups(state,ctx,i)>completeGroups(prev,ctx,i);
          view.character.celebration=hotel?'hotel':district?'district':undefined;
          if(hotel)view.pendingReaction='cheer';
          view.character.intensity=hotel||district?1.5:.8+Math.min(.75,Math.abs(gain)/550);
          if(gain>=500 && reaction==='collect')view.pendingReaction='cheer';
        }
      }
      if (p.position !== view.shownPosition) {
        this.enqueueMove(state, view, p.id, view.shownPosition, p.position, p.inJail);
        view.shownPosition = p.position;
        this.focusPlayer = p.id;
      }
    });
    if(this.lake && prev && prev!==state && !this.reduceMotion && Number.isFinite(this.speed)){
      const deal=state.players.find(p=>p.money-(prev.players[p.id]?.money??p.money)>=500);
      if(deal)for(const [id,view] of this.tokens.entries()){
        if(id!==deal.id && !view.wasBankrupt && !view.pendingReaction && !view.inJail)
          view.pendingReaction='surprise';
      }
    }
    if (!this.tokens.some((t) => t.queue.length)) this.focusPlayer = state.current;
    this.currentPlayer = state.phase === 'gameOver' && state.winner !== null ? state.winner : state.current;
    if (state.phase === 'gameOver') this.focusPlayer = this.currentPlayer;
    this.winner = state.phase === 'gameOver' ? state.winner : null;
    const instant = !Number.isFinite(this.speed);
    if (this.winner !== null && this.winner !== this.celebratedWinner && !this.reduceMotion && !instant) {
      this.celebratedWinner = this.winner;
      const winPos = this.tokens[this.winner]?.mesh.position.clone() ?? new THREE.Vector3(0, 0.5, 0);
      winPos.y += 0.65;
      if(this.lake && this.tokens[this.winner])this.tokens[this.winner].character.celebration='winner';
      this.fx.burstVictory(winPos);
      this.frameShot('victory',this.tokens[this.winner]?.mesh ?? null,this.lake?6:4.2);
    } else if (this.winner === null) {
      this.celebratedWinner = null;
    }
    this.round = state.round ?? 1;
    // alla prima partita mostrata il cielo parte già dall'ora giusta
    if (this.skyPhase < 0) this.skyPhase = this.skyMode === 'cycle' ? (this.round - 1) % SKY_STEPS : this.skyMode === 'day' ? 0 : 2;

    if(this.city.ground && (!this.lake || prev!==state)){
      const projects=visibleProjects(state);
      this.city.updateDistricts(projects.find(p=>p.id==='lago-mercato')?.stage??0,projects.find(p=>p.id==='venti-faro')?.stage??3);
      this.projects.update(projects,this.city.ground);
    }
    if(!this.lake || prev!==state)this.shops.update(state);
    if(this.lake && prev?.round!==state.round){
      this.city.leafTone.value.setHex([0x8dd757,0x378238,0xef722e,0xe3f4ff][season(state.round)]);
      this.city.seasonTint.value.setHex([0xfffaf7,0xffffef,0xffcf9a,0xdbefff][season(state.round)]);
      if(prev && festival(state.round))this.onFestival?.();
    }
    if(prev!==state) this.lake?.update(prev,state,!this.reduceMotion && Number.isFinite(this.speed));
    if(!this.lake || prev!==state)this.updateBuildings(state, prev !== null);
    this.setSelected(selected);
  }

  private createTokenView(state: GameState, playerId: number): TokenView {
    const p = state.players[playerId];
    const mesh = new THREE.Group();
    const size = tokenScale(state.players.length);
    mesh.position.copy(this.tokenRest(p.id, p.position));
    mesh.rotation.y = restYaw(mesh.position);
    mesh.visible = !p.bankrupt;
    this.scene.add(mesh);
    const character = createCharacter(appearanceOf(p), CHARACTER_HEIGHT * size);
    mesh.add(character.root);
    const view: TokenView = { mesh, shownPosition: p.position, queue: [], hopTime: 0, character, hideAt: 0, wasBankrupt: p.bankrupt, inJail: p.inJail, pendingReaction: null };
    return view;
  }

  // Prepara i salti casella per casella. Indietro di poche caselle (carte) si cammina all'indietro;
  // verso la Caserma si fa un unico grande salto.
  private enqueueMove(state: GameState, view: TokenView, playerId: number, from: number, to: number, jailed: boolean): void {
    const path = route(state, playerId, from, to, boardSize(), jailed && board.spaces[to].type === 'jail');

    let prev = view.queue.length ? view.queue[view.queue.length - 1].to : view.mesh.position.clone();
    let origin = from;
    // playDt include già la velocità. Riportiamo la durata al tempo della scena.
    const ms = travelMs(state, playerId);
    const seconds = ms && path.length && Number.isFinite(this.speed) ? ms * this.speed / (1000 * path.length) : undefined;
    for (const idx of path) {
      const next = this.tokenRest(playerId, idx);
      view.queue.push({ origin, index: idx, from: prev, to: next, seconds, height: path.length === 1 && jailed ? 2 : 0.155 });
      origin = idx;
      prev = next;
    }
    if (this.reduceMotion || !Number.isFinite(this.speed)) {
      view.hopTime = 0;
      view.mesh.position.copy(prev);
      view.queue = [];
    }
  }

  private updateBuildings(state: GameState, animateNew = false): void {
    const marks=playerMarks(state.players);
    const seenGroups = new Set<string>();
    board.spaces.forEach((space, i) => {
      const group = this.buildings[i];
      const own = state.ownership[space.id];
      const isFirstOfGroup = space.type === 'property' && !seenGroups.has(space.group);
      if (isFirstOfGroup && space.type === 'property') seenGroups.add(space.group);
      const lm = isFirstOfGroup && space.type === 'property' ? state.landmarks?.[space.group] : undefined;
      const holders = isFirstOfGroup && space.type === 'property' ? sharesOf(state, space.group) : [];
      const key = `${own ? `${own.owner}-${own.houses}-${own.mortgaged}` : ''}|${lm ? `${lm.id}-${lm.owner}` : ''}|${holders.join(',')}`;
      if (group.userData.key === key) return;
      const prevHouses = (group.userData.houses as number | undefined) ?? 0;
      const prevLm = (group.userData.lm as string | undefined) ?? '';
      const currHouses = own?.houses ?? 0;
      const currLm = lm?.id ?? '';
      const builtStructure = animateNew && !this.reduceMotion && Number.isFinite(this.speed) && (currHouses > prevHouses || (!!currLm && currLm !== prevLm));
      group.userData.key = key;
      group.userData.houses = currHouses;
      group.userData.lm = currLm;
      if(this.properties)this.properties.dirty=true;
      group.clear();
      let burstAnchor: THREE.Vector3 | null = null;
      let burstColor: string | undefined;
      if (own) {
        const ownerColor = playerColor(state.players[own.owner]);
        // bandierina del proprietario: il suo colore e la sua sigla, così si riconosce anche senza i colori
        const makeFlag=()=>makeOwnerFlag(ownerColor,marks[own.owner],own.mortgaged);
        // Le stoffe traslucide devono mantenere l'ordinamento per profondità.
        const flag = this.properties && !own.mortgaged
          ? this.properties.create('flag',ownerColor+'|'+marks[own.owner],makeFlag) : makeFlag();
        // nell'angolo esterno della casella, lontano dalle case
        flag.position.set(0.384, 0, 0.53);
        this.placeOnBand(flag, i);
        group.add(flag);
        if (animateNew && !this.reduceMotion && Number.isFinite(this.speed) && group.userData.owner !== own.owner) {
          this.startPop(flag);
          if (this.winner === null) this.frameShot('purchase',group,1.18);
        }
        if (own.houses === 5) {
          const hotel = this.properties?.create('hotel',ownerColor,()=>makeHotel(ownerColor)) ?? makeHotel(ownerColor);
          this.placeOnBand(hotel, i);
          group.add(hotel);
          if (builtStructure && currHouses > prevHouses) {
            this.startPop(hotel,0,true);
            burstAnchor = group.position.clone().add(hotel.position);
            burstColor = ownerColor;
          }
        } else {
          for (let h = 0; h < own.houses; h++) {
            // case di forme diverse, con un dettaglio del colore del proprietario
            const style=houseStyle(i+h);
            const house = this.properties?.create('house'+style,ownerColor,()=>makeHouse(style,ownerColor)) ?? makeHouse(style,ownerColor);
            house.position.set(-0.33 + h * 0.22, 0, 0);
            this.placeOnBand(house, i);
            group.add(house);
            if (builtStructure && h >= prevHouses) {
              this.startPop(house, (h - prevHouses) * 0.14,true);
              burstAnchor = group.position.clone().add(house.position);
              burstColor = ownerColor;
            }
          }
        }
      }
      group.userData.owner = own?.owner;
      if (lm) {
        const owner = state.players[lm.owner];
        if (owner) {
          const ownerColor = playerColor(owner);
          const monument = makeLandmark(lm.id, ownerColor);
          monument.position.set(-0.24, 0, 0.34);
          this.placeOnBand(monument, i);
          group.add(monument);
          if (builtStructure && currLm !== prevLm) {
            this.startPop(monument);
            burstAnchor = group.position.clone().add(monument.position);
            burstColor = ownerColor;
          }
        }
      }
      if (holders.length > 0) {
        const badgeColors = holders.map((h) => playerColor(state.players[h] ?? state.players[0]));
        const badges = makeShareBadges(badgeColors);
        badges.position.set(-0.2, 0, 0.64);
        this.placeOnBand(badges, i);
        group.add(badges);
      }
      if (burstAnchor) {
        if (this.winner === null) this.frameShot('build',group,1.52);
        burstAnchor.y += 0.28;
        this.fx.burstBuild(burstAnchor, burstColor);
      }
    });
  }

  private startPop(obj: THREE.Object3D, delay = 0, building=false): void {
    obj.scale.setScalar(0.01);
    const layers=this.lake && building ? obj.children.filter(part=>part.visible).sort((a,b)=>a.position.y-b.position.y) : undefined;
    this.popAnims.push({ obj, t: -delay, layers });
  }

  // Sposta un edificio sulla fascia colorata (il lato della casella verso il centro del tabellone).
  private placeOnBand(obj: THREE.Object3D, index: number): void {
    const angle = textRotation(index);
    const local = obj.position.clone().add(new THREE.Vector3(0, 0, -0.36));
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    obj.position.copy(local);
    obj.rotation.y = angle;
  }

  private setSelected(spaceId: string | null): void {
    if (spaceId === this.selected) return;
    this.selected = spaceId;
    this.fillTag();
  }

  private updateEdges(dt: number, still: boolean): void {
    const token = this.tokens[this.focusPlayer];
    const event = this.lastState?.event;
    const eventColor = event && ({ festa: 0xff66ea, lavori: 0xff6721, mercatino: 0x47fb81, manutenzione: 0xf04b55 })[event.id];
    const next = this.dice.rolling ? undefined : token?.queue[0];
    const active = this.dice.rolling && token?.queue.length
      ? token.queue[0].origin
      : next?.index ?? token?.shownPosition;
    const k = still ? 1 : 1 - Math.exp(-dt * 14);
    this.route.fill(-1);
    if(next)for(let j=token.queue.length-1;j>=0;j--)this.route[token.queue[j].index]=j;
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[i];
      const focus = !this.busy && (tile.userData.spaceId === this.hovered || tile.userData.spaceId === this.selected);
      const edge = this.edges[i];
      const mat = edge.material;
      const ahead = this.route[i];
      const sp = board.spaces[i];
      const district = event && sp.type === 'property' && sp.group === event.group;
      const auction = this.lastState?.auction?.spaceId === sp.id;
      const pulse = still || (!district && ahead<=0) ? 1 : 0.8 + 0.2 * Math.sin(this.clock.elapsedTime*5 - ahead*0.68);
      const decision = this.lastState?.phase === 'buy' || this.lastState?.phase === 'cardChoice';
      const trail = !still && this.lastStep === i && this.stepUntil > this.clock.elapsedTime;
      const opacity = (decision && !next && i === active) || focus || auction || trail ? 1 : ahead > 0 ? (this.lake ? .94/(1+.24*ahead) : .87)*pulse : district ? pulse : i === active ? (still ? 1 : 0.87 + 0.13 * Math.sin(this.clock.elapsedTime * 4)) : 0;
      mat.opacity += (opacity - mat.opacity) * k;
      mat.color.setHex(trail && this.arrived ? 0xfff0ae : trail ? 0xffd57a : focus ? 0x42f7ef : auction ? 0xb389ff : ahead >= 0 ? 0xffc421 : district && eventColor ? eventColor : 0xffc421);
      edge.visible = mat.opacity > 0.01;
      const face = (tile.material as THREE.MeshStandardMaterial[])[1];
      face.emissiveIntensity = 0.045 + 0.38 * this.night + 0.2 * mat.opacity;
    }
  }

  // ---------- qualità grafica ----------

  private applyQuality(): void {
    const q = {...QUALITY_SETTINGS[this.lake && this.budget.level===3?'bassa':this.level]};
    if(this.lake){
      q.shadows=q.shadows && lakePrefs.shadows>0;
      if(lakePrefs.shadows===50)q.shadowMap/=2;
      this.gate.reset();
    }
    if(!this.lake)this.renderer.setPixelRatio(this.lowResolution ? .65 : Math.min(window.devicePixelRatio, q.pixelRatio));
    this.shadowAge=1;
    this.renderer.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    if (q.shadows && this.sun.shadow.mapSize.width !== q.shadowMap) {
      this.sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if(this.lake)this.detail.set(this.budget.level===3,this.city.group,this.tiles);
    this.scene.environment = this.level === 'alta' && this.budget.level<2 ? getStudioEnvMap(this.renderer) : null;
    this.city.setDetail(q);
    this.resize();
    this.onQualityChange?.(this.level, this.lowered);
  }

  // ---------- cielo ----------

  // Ogni giro la giornata avanza di una tappa (giorno, tramonto, notte, alba); oppure resta fissa.
  private skyKeys?:ReturnType<typeof skyAt>[];
  private previousPhase=NaN;
  private updateSky(dt: number): void {
    if(this.studio){
      this.skyPhase=this.studio.phase;
      this.weather.mode=this.studio.weather;
    }
    this.skyTarget = this.studio?.phase ?? (this.weather.mode === 'sunset' ? 1 : this.skyMode === 'day' ? 0 : this.skyMode === 'night' ? 2 : (this.round - 1) % SKY_STEPS);
    // prima di conoscere la partita si aspetta (update() fissa l'ora giusta)
    if (this.skyPhase < 0) return;
    this.skyMoving = false;
    if (this.reduceMotion || !Number.isFinite(this.speed)) this.skyPhase = this.skyTarget;
    else {
      // si va sempre avanti, come il tempo
      const ahead = (this.skyTarget - this.skyPhase + SKY_STEPS) % SKY_STEPS;
      if (ahead > 1e-3) this.skyPhase = (this.skyPhase + Math.min(ahead, dt * 0.35)) % SKY_STEPS;
      this.skyMoving = ahead > 1e-3;
    }
    if(this.lake)this.skyKeys??=Array.from({length:SKY_STEPS},(_,i)=>skyAt(i));
    const k = this.skyKeys?.[this.skyPhase]??skyAt(this.skyPhase);
    this.skyColor.setHex(k.bg);
    const dusk = 4*k.night*(1-k.night);
    if(!this.lake || this.previousPhase!==this.skyPhase || this.dirty){
      this.hemi.color.setHex(k.hemiSky);
      this.hemi.groundColor.setHex(k.hemiGround).lerp(this.bounce,.16*(1-k.night));
      this.sun.color.setHex(k.sunColor);
      this.sun.position.set(Math.cos(k.sunAngle + 0.9) * 10, 13-6*dusk, Math.sin(k.sunAngle + 0.9) * 10);
      if(this.lake)this.sun.position.y-=dusk*2.7;
      this.rim.position.set(-this.sun.position.x,6,-this.sun.position.z);
      this.rim.color.copy(this.bounce).lerp(this.skyColor, k.night * 0.5);
      this.rim.intensity = 0.52 + 0.38*dusk + 0.28 * k.night;
      this.night = k.night;
      this.scene.environmentIntensity = 0.38 - 0.16 * k.night;
      this.city.setNight(k.night,k.sunAngle);
    }
    this.sun.intensity=k.sun;
    this.hemi.intensity=k.hemi*.84;
    if(this.lake && !this.reduceMotion && Number.isFinite(this.speed) && weatherFor('lago',this.round,this.weather.mode)==='rain')
      this.hemi.intensity+=lightning(this.lake.seconds)*1.1;
    this.previousPhase=this.skyPhase;
    this.weather.update(dt, this.round, this.reduceMotion, this.level === 'bassa', this.skyColor, this.fog, this.sun, k.night);
    if(this.lake){
      this.fog.density+=.001+.004*dusk;
      this.fog.color.lerp(this.bounce,.16*dusk);
    }
  }

  // ---------- ciclo di animazione ----------

  private gate=new FrameGate();
  private visibility=()=>{
    this.gate.reset();
    if(document.hidden){
      cancelAnimationFrame(this.frame);
      this.sleeping=true;
    }else this.wake();
  };
  private loop = (timestamp?:number): void => {
    if(this.lake && document.hidden){this.sleeping=true;return;}
    this.frame = requestAnimationFrame(this.loop);
    if(this.lake && timestamp!==undefined && !this.gate.accept(timestamp,lakePrefs.energy?30:lakePrefs.fps))return;
    const measuring=this.container.hasAttribute('data-measure');
    const cpuStart=measuring?performance.now():0;
    this.meter?.begin();
    const elapsed=this.clock.getDelta();
    const dt = Math.min(elapsed, this.lake ? .16 : .1);
    // In automatico si riduce solo il buffer WebGL se anche il livello minimo
    // resta sotto 10 fps. Le scritte HTML conservano la risoluzione nativa.
    if(this.qualityChoice==='auto' && this.level==='bassa' && !this.lowResolution){
      this.slowFrames = elapsed>.1 ? this.slowFrames+1 : Math.max(0,this.slowFrames-1);
      if(this.slowFrames>=8){
        this.lowResolution=true;
        this.dirty=true;
        this.applyQuality();
      }
    }
    if(this.lake && !document.hidden && this.budget.sample(elapsed,this.lake.ultra)){
      this.applyQuality();
      this.dirty=true;
    }
    let moving = false;
    const reduced=this.reduceMotion;
    const still = reduced || !Number.isFinite(this.speed);
    const playDt = still ? dt : dt * this.speed;
    if (still && (this.dice.rolling || this.tokens.some(t => t.queue.length))) this.skip();
    this.dice.update(dt, this.speed, still, this.clock.elapsedTime);
    const diceRolling = this.dice.rolling;
    const turnK = 1 - Math.exp(-dt * 10);
    // le reazioni partono quando tutti sono fermi (chi incassa aspetta che arrivi chi paga)
    const allStill = !diceRolling && !this.tokens.some((t) => t.queue.length);
    this.seats.fill(-1);this.neighbours.fill(-1);
    for(let i=this.tokens.length-1;i>=0;i--){
      const t=this.tokens[i];
      if(!t.mesh.visible)continue;
      this.neighbours[t.shownPosition]=this.seats[t.shownPosition];
      this.seats[t.shownPosition]=i;
    }
    for (let seat=0;seat<this.tokens.length;seat++) {
      const t=this.tokens[seat];
      const other=this.seats[t.shownPosition];
      const neighbour=this.tokens[other===seat?this.neighbours[t.shownPosition]:other];
      if(this.lake && !t.mesh.visible && t.wasBankrupt && !t.queue.length && !t.hideAt)continue;
      if(this.lake && t.hideAt){
        const exit=1-THREE.MathUtils.clamp((t.hideAt-this.clock.elapsedTime)*this.speed/1.8,0,1);
        t.mesh.scale.setScalar(1-THREE.MathUtils.smoothstep(exit,.45,1));
        t.mesh.rotation.y+=playDt*exit*3;
      }
      if (t.hideAt && ((this.lake && still) || this.clock.elapsedTime > t.hideAt)) {
        t.mesh.visible = false;
        t.hideAt = 0;
      }
      const hop = t.queue[0];
      const age=this.salute?(this.clock.elapsedTime-this.salute.start)*this.speed:2;
      const partner=age<1.3 && !still && this.salute ? seat===this.salute.from?this.salute.to:seat===this.salute.to?this.salute.from:-1:-1;
      t.character.five=partner>=0?Math.sin(Math.PI*age/1.3):0;
      t.character.lean=0;
      if(!hop){
        const crowded=!!neighbour;
        const step=crowded && !still ? .043*Math.sin(this.clock.elapsedTime*3+seat):0;
        t.character.root.position.x+=(step-t.character.root.position.x)*turnK;
      }
      t.character.anticipate=diceRolling && !!hop && !still;
      const die=this.dice.diceObjects[0].position;
      const toDieX=die.x-t.mesh.position.x,toDieZ=die.z-t.mesh.position.z;
      const side=toDieX*Math.cos(t.mesh.rotation.y)-toDieZ*Math.sin(t.mesh.rotation.y);
      t.character.diceGaze=diceRolling && !still ? Math.tanh(side*1.6) : undefined;
      if (!hop || diceRolling) {
        if (hop) moving = true;
        // fermo: guarda verso l'esterno; il vincitore esulta, in Caserma si siede
        if (!t.wasBankrupt) {
          const winner = this.winner === seat;
          t.character.setBase(winner ? 'cheer' : t.inJail ? 'sit' : 'idle');
          if (allStill && t.pendingReaction) {
            if (!still && !winner) {
              t.character.react(t.pendingReaction);
              if (t.pendingReaction === 'cheer' || t.pendingReaction === 'build') this.voice(seat, t);
              if (Number.isFinite(this.speed) && (t.pendingReaction === 'collect' || t.pendingReaction === 'cheer')) {
                const origin = t.mesh.position.clone();
                origin.y += 0.55;
                this.fx.burstCoins(origin, t.pendingReaction === 'cheer' ? 14 : 9);
              }
            }
            t.pendingReaction = null;
          }
          const trade=this.lastState?.trade;
          const peer=trade && (trade.from===seat || trade.to===seat) ? this.tokens[trade.from===seat?trade.to:trade.from].mesh.position : null;
          t.character.social=!!neighbour && !still;
          t.character.reply=!!neighbour && seat>this.tokens.indexOf(neighbour);
          const friend=t.character.five && this.salute ? this.tokens[this.salute.from===seat?this.salute.to:this.salute.from].mesh.position:null;
          const face = friend ?? peer ?? neighbour?.mesh.position ?? (winner || t.character.reacting ? this.camera.position : null);
          const angle = face ? Math.atan2(face.x - t.mesh.position.x, face.z - t.mesh.position.z)
            : restYaw(t.mesh.position);
          t.mesh.rotation.y=turnTowards(t.mesh.rotation.y,angle,still?1:turnK);
        }
        const distant=!!this.lake && !still && seat!==this.focusPlayer && !diceRolling &&
          !t.character.reacting && this.camera.position.distanceToSquared(t.mesh.position)>225;
        t.character.update(playDt,distant,reduced);
        continue;
      }
      moving = true;
      // la pedina parte quando i dadi si sono fermati
      t.hopTime += playDt;
      const big = hop.height > 1;
      const dur = hop.seconds ?? (big ? HOP_SECONDS * 3 : HOP_SECONDS);
      const u = Math.min(t.hopTime / dur, 1);
      const progress = u * u * (3 - 2 * u);
      t.mesh.position.lerpVectors(hop.from, hop.to, big || this.lake && (t.queue.length===1 || u<.01) ? progress : u * 0.62 + progress * 0.38);
      if(this.lake){
        const next=t.queue[1];
        const bend=next?(hop.to.x-hop.from.x)*(next.to.z-hop.to.z)-(hop.to.z-hop.from.z)*(next.to.x-hop.to.x):0;
        t.character.lean=Math.sign(bend)*.23*Math.sin(Math.PI*u);
        t.character.root.position.x*=1-turnK;
      }
      t.mesh.position.y = 4 * u * (1 - u) * hop.height;
      // cammina guardando dove va (il salto verso la Caserma è un salto vero)
      t.character.setBase(big ? 'jump' : t.queue.length > 3 ? 'run' : 'walk', 0.12, true);
      t.character.update(playDt);
      const dx = hop.to.x - hop.from.x;
      const dz = hop.to.z - hop.from.z;
      if (dx * dx + dz * dz > 1e-4) t.mesh.rotation.y = turnTowards(t.mesh.rotation.y, Math.atan2(dx, dz), turnK);
      if (u >= 1) {
        this.lake?.land(hop.index);
        t.queue.shift();
        t.hopTime = t.queue.length ? t.hopTime - dur : 0;
        this.lastStep = hop.index;
        this.arrived = !t.queue.length;
        this.stepUntil = this.clock.elapsedTime + (this.arrived ? .56 : .17) / this.speed;
        if (!t.queue.length) {
          if(this.lake && t.inJail)this.frameShot('jail',t.mesh,1.4);
          this.fx.land(hop.to);
          t.character.land();
        }
        this.onHop?.();
      }
    }
    // freccia sopra la pedina di turno, che sale e scende piano
    const active = this.tokens[this.currentPlayer]?.mesh;
    this.marker.visible = !this.cinema && !!active && active.visible;
    if (active) {
      const top = (CHARACTER_HEIGHT * 1.7 + 0.15) * tokenScale(this.playerCount);
      const hover = still ? 0 : Math.sin(this.clock.elapsedTime * 3) * 0.045;
      this.marker.position.set(active.position.x, active.position.y + top + hover, active.position.z);
      if (!still) this.marker.rotation.y += dt * 1.5;
    }
    if (diceRolling) moving = true;
    if (moving !== this.busy) {
      this.busy = moving;
      this.onBusyChange(moving);
    }
    this.updateSky(dt);
    this.coast.update(reduced ? 0 : dt, this.night);
    this.updateEdges(dt, still);
    // con "automatica", se il gioco va a scatti si scende di un gradino (una volta sola)
    if (this.qualityChoice === 'auto' && (moving || (!!this.lake && !still && !document.hidden && elapsed<.25))) {
      const lower = this.watch.tick(dt, this.level);
      if (lower) {
        this.level = lower;
        this.lowered = true;
        this.applyQuality();
      }
    }
    if (allStill && this.pendingDraw) {
      const card=this.city.draw(this.pendingDraw.deck,this.pendingDraw.id);
      if(this.lake && card && !this.shot && !this.cinema && !still && !this.rig.moved && this.cameraMode==='follow')
        this.shot={kind:'card',subject:card,progress:0,duration:.85,lake:true};
      this.pendingDraw = null;
    }
    const drawing = this.city.updateDraws(this.lake?playDt*.8:playDt, still);
    this.city.setStreetDetail(this.budget.level<3 && this.level!=='bassa' && this.rig.zoom<1.38);
    this.city.update(dt, still);
    if(this.lake){
      this.lake.near=this.budget.level<2 && (this.camera.position.length()<14 || this.lake.ultra);
      this.city.lakeRain.value=weatherFor('lago',this.round,this.weather.mode)==='rain' && !still && this.level!=='bassa'?1:0;
    }
    this.fair.tick(still ? 0 : this.clock.elapsedTime);
    if (still) this.fx.clear();
    else this.fx.update(playDt);
    if(this.properties && this.popAnims.length)this.properties.dirty=true;
    // Animazione elastica di apparizione per le nuove costruzioni
    for (let i = this.popAnims.length - 1; i >= 0; i--) {
      const a = this.popAnims[i];
      a.t = still ? 1 : Math.min(1, a.t + playDt * 1.48);
      if (a.t < 0) continue;
      a.layers?.forEach((part,index,layers)=>{
        const stage=Math.floor(index*3/layers.length);
        part.visible=a.t>=stage*.25;
      });
      const u = 1 - a.t;
      const rise = THREE.MathUtils.smoothstep(a.t, 0.09, 0.83) + 0.065 * Math.sin(Math.max(0, a.t-0.64)*Math.PI/0.36);
      const width = 1 - u ** 5;
      a.obj.scale.set(width, Math.max(0.01, rise), width);
      if (a.t >= 1) {
        a.obj.scale.setScalar(1);
        this.popAnims.splice(i, 1);
      }
    }
    const follow = this.cameraMode === 'follow' ? this.tokens[this.focusPlayer]?.mesh ?? null : null;
    if (still || this.rig.moved || !follow) this.shot = null;
    if (this.shot && (this.shot.progress += playDt / this.shot.duration) >= 1) this.shot = null;
    const closeDice = diceRolling && !(this.lake && this.shot?.kind==='portrait') && !!follow && !this.rig.moved;
    let target = closeDice ? this.dice.focus : this.shot ? this.shot.subject : follow;
    const next=this.tokens[this.focusPlayer]?.queue[0];
    if(this.lake && follow && next && !closeDice && !this.shot && !this.rig.moved && !still){
      this.lead.position.lerpVectors(follow.position,next.to,next.height>1?.1:.34);
      target=this.lead;
    }
    this.rig.lakeTracking=!!this.lake;
    if(this.lake&&!this.cinema&&!lakePrefs.camera&&!this.rig.moved)target=null;
    this.rig.update(moving && !this.cinema ? Math.max(playDt, dt) : dt, target, still, closeDice, this.shot ?? undefined, moving && !diceRolling);
    if(this.studio?.street)this.studio.update(this.camera,dt);
    if(this.lake)this.lake.view(this.camera);
    this.lake?.step(dt*lakePrefs.motion/100,playDt*(this.lastState?.players[this.focusPlayer]?.isBot?1.45:1),still,this.night,this.level,this.tokens,this.lastState,weatherFor('lago',this.round,this.weather.mode)==='rain',moving,this.city,this.skyPhase,diceRolling?this.dice.diceObjects:this.noDice);
    // Con velocità istantanea, mentre si aspetta solo la scomparsa dei dadi,
    // basta ripresentare la scena quando cambia qualcosa.
    if(this.meter?.running || this.studio || !still || this.dirty || this.skyMoving || moving || !this.rig.settled || !this.dice.visibleUntil){
      if(this.onEnvironment && this.clock.elapsedTime>=this.nextMix){
        this.nextMix=this.clock.elapsedTime+.24;
        const p=this.camera.position;
        const climate=weatherFor(currentBoard(),this.round,this.weather.mode);
        const storm=climate==='rain'||climate==='snow';
        this.onEnvironment({distance:p.length(),x:-p.x,z:-p.z,dayPhase:(this.skyPhase*.25+.5)%1,
          wind:storm?.88:currentBoard()==='venti'?.68:.27,rain:storm?.85:0});
      }
      if(this.lake){
        this.properties?.sync();
        this.rims?.sync();
        this.faces?.sync();
        this.shadowAge+=elapsed;
        this.renderer.shadowMap.autoUpdate=false;
        if(this.dirty || ((!still || moving || this.skyMoving || this.popAnims.length) && this.shadowAge>=(moving?.045:this.lake&&!this.skyMoving?.33:.125))){
          this.baked?.update(this.renderer,this.sun,this.lake.ultra && !this.skyMoving && this.budget.level===0);
          this.renderer.shadowMap.needsUpdate=true;
          this.shadowAge=0;
        }
        this.lake.pressure=this.budget.level;
      }
      if(this.lake) this.lake.render(this.renderer,this.scene,this.camera,this.level,this.night,this.cinema,
        !closeDice && this.shot?.subject ? this.camera.position.distanceTo(this.shot.subject.getWorldPosition(this.focalPoint)) : 0);
      else this.renderer.render(this.scene, this.camera);
      if(measuring){
        const {render,memory}=this.renderer.info;
        this.container.dataset.measure=JSON.stringify({calls:render.calls,triangles:render.triangles,cpuMs:performance.now()-cpuStart,quality:this.qualityChoice,...memory});
      }
      this.dirty=false;
    }
    this.placeTag();
    this.projectEvent();
    // tutto fermo da qualche secondo (pedine, dadi, camera, cielo, reazioni, particelle): ci si ferma
    this.meter?.end(this.lake?.ultra?'ultra':this.level,this.budget.level);
    const calm = !this.meter?.running &&
      !this.studio?.street && (!this.cinema || still || this.rig.moved) &&
      !moving &&
      this.stepUntil <= this.clock.elapsedTime &&
      !this.shot &&
      !this.skyMoving &&
      !drawing &&
      !this.fx.active && !this.lake?.active &&
      this.popAnims.length === 0 &&
      this.rig.settled &&

      this.dice.visibleUntil === 0 &&
      !this.tokens.some((t) => t.pendingReaction || t.character.reacting);
    this.stillFor = calm ? this.stillFor + dt : 0;
    if (this.stillFor > (still ? 0 : this.lake ? 1.5 : 4)) {
      this.sleeping = true;
      cancelAnimationFrame(this.frame);
    }
  };

  // Riprende a disegnare dopo una pausa (nuovo stato, tocco, cambio di vista o di dimensione).
  wake(): void {
    this.dirty=true;
    this.stillFor = 0;
    if (!this.sleeping || this.disposed || (this.lake && document.hidden)) return;
    this.gate.reset();
    this.sleeping = false;
    this.clock.getDelta();
    this.frame = requestAnimationFrame(this.loop);
  }

  // Vero se la scena è in pausa (per i test).
  get isSleeping(): boolean {
    return this.sleeping;
  }

  saveLakePhoto(): void {
    if(!this.lake || !this.cinema)return;
    this.lake.render(this.renderer,this.scene,this.camera,this.level,this.night,true);
    this.renderer.domElement.toBlob(blob=>{
      if(!blob)return;
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download='Lago-Imbarcadero.png';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    });
  }

  get cinema(): boolean { return this.rig.cinema; }

  private priorCamera = { yaw: 0, zoom: 1 };

  setCinema(active: boolean): void {
    if (active === this.cinema) return;
    if (active) this.priorCamera = { yaw: this.rig.yaw, zoom: this.rig.zoom };
    if(this.lake && active){
      this.beforeStudio={phase:this.skyPhase,weather:this.weather.mode};
      this.studio=new LakeStudio(this.container.parentElement!,Math.max(0,this.skyPhase),this.weather.mode,()=>this.wake());
    }else if(this.beforeStudio){
      this.skyPhase=this.beforeStudio.phase;
      this.weather.mode=this.beforeStudio.weather;
      this.beforeStudio=undefined;
      this.studio?.dispose();
      this.studio=undefined;
    }
    this.rig.cinema = active;
    this.container.closest('.game')?.classList.toggle('cinema',active);
    this.shot = null;
    this.setHovered(null);
    this.resize();
    if (active) this.rig.reset();
    else Object.assign(this.rig, this.priorCamera);
    this.syncReset();
    this.wake();
  }

  private phoneDock = () => this.container.closest('.game.ph')?.querySelector<HTMLElement>('.ph-dock') ?? null;

  // Telefono in verticale: quanto tabellone copre il pannello in basso quando si allunga.
  private dockOverlap(): number {
    const dock = this.phoneDock();
    if (!dock || getComputedStyle(dock).position !== 'absolute') return 0;
    return Math.max(0, this.container.getBoundingClientRect().bottom - dock.getBoundingClientRect().top);
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    if(this.lake){
      const max=this.lowResolution?.65:Math.min(window.devicePixelRatio,QUALITY_SETTINGS[this.level].pixelRatio);
      const ratio=this.budget.ratio(w,h,max,this.lake.ultra)*lakePrefs.scale/100;
      if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio);
    }
    const canvas=this.renderer.domElement,ratio=this.renderer.getPixelRatio();
    if(!this.lake||canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))
      this.renderer.setSize(w, h, false);
    if (this.cinema) return this.rig.resize(w,h);
    const styles = getComputedStyle(this.container);
    const gap = parseFloat(styles.getPropertyValue('--gap')) || 0;
    const width = (name: string) => {
      const el = this.container.closest('.game')?.querySelector<HTMLElement>(name);
      return el && getComputedStyle(el).position === 'fixed' ? el.offsetWidth + gap : 0;
    };
    const desktop = window.matchMedia('(min-width: 901px)').matches;
    this.rig.resize(w, h, desktop ? width('.players-list') : 0, desktop ? width('.side') : 0, this.dockOverlap(), desktop ? 76 : 68);
  }

  // ---------- gesti: tocco, trascinamento, pizzico, rotella ----------

  private pointers = new Map<number, { x: number; y: number }>();
  private down = { x: 0, y: 0 };
  private dragged = false;
  private hovered: string | null = null;
  private tag = document.createElement('div');
  private resetBtn = document.createElement('button');

  private tileAt(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.intersectObjects(this.tiles, false)[0]?.object.userData.spaceId ?? null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.wake();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) {
      this.down = { x: e.clientX, y: e.clientY };
      this.dragged = false;
    } else this.dragged = true;
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent): void => {
    const before = this.pointers.get(e.pointerId);
    if (!before) {
      // il mouse che passa sopra una casella mostra il suo cartellino
      if (!this.cinema && e.pointerType === 'mouse') this.setHovered(this.tileAt(e.clientX, e.clientY));
      return;
    }
    const others = [...this.pointers.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const now = { x: e.clientX, y: e.clientY };
    if (others.length === 0) {
      // un dito (o il mouse premuto): si gira intorno
      if (!this.dragged && Math.hypot(now.x - this.down.x, now.y - this.down.y) <= 6) return;
      this.dragged = true;
      this.setHovered(null);
      if(this.studio?.street)this.studio.turn(now.x-before.x);
      else this.rig.rotate(-(now.x - before.x) * 0.008);
    } else {
      // due dita: pizzico per avvicinarsi, rotazione per girare
      const o = others[0];
      const d0 = Math.hypot(before.x - o.x, before.y - o.y);
      const d1 = Math.hypot(now.x - o.x, now.y - o.y);
      if (d0 > 0 && d1 > 0) this.rig.zoomBy(d0 / d1);
      const a0 = Math.atan2(before.y - o.y, before.x - o.x);
      const a1 = Math.atan2(now.y - o.y, now.x - o.x);
      this.rig.rotate(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)));
    }
    this.pointers.set(e.pointerId, now);
    this.syncReset();
    this.wake();
  };

  private onPointerUp = (e: PointerEvent): void => {
    const was = this.pointers.delete(e.pointerId);
    if (this.cinema || !was || this.dragged || this.pointers.size) return;
    // un tocco durante un'animazione la salta, invece di selezionare una casella
    if (this.busy || (this.shot && this.shot.kind!=='intro')) {
      this.skip();
      return;
    }
    const hit = this.tileAt(e.clientX, e.clientY);
    const balloon=this.city.balloon;
    if(this.lake && balloon?.visible && this.raycaster.intersectObject(balloon,true).length){
      this.lake.pop(balloon.position);
      this.wake();
      return;
    }
    if (hit) this.onSpaceClick(hit);
  };

  private onPointerCancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
  };

  private onPointerLeave = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') this.setHovered(null);
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoomBy(Math.exp(Math.max(-1, Math.min(1, e.deltaY / 300))));
  };

  // Anche dalla tastiera (+ e −, Maiusc con le frecce).
  zoomBy(factor: number): void {
    this.rig.zoomBy(factor);
    this.syncReset();
    this.wake();
  }

  rotateBy(radians: number): void {
    this.rig.rotate(radians);
    this.syncReset();
    this.wake();
  }

  // Torna alla vista proposta (dietro la pedina, o d'insieme).
  resetView(): void {
    this.rig.reset();
    this.syncReset();
    this.wake();
  }

  get viewMoved(): boolean {
    return this.rig.moved;
  }

  private syncReset(): void {
    this.resetBtn.hidden = !this.rig.moved;
    this.resetBtn.textContent = this.camMode === 'follow' ? `${t('board3d.resetFollow')}` : `${t('board3d.resetOverview')}`;
  }

  // ---------- cartellino della casella ----------

  private setHovered(spaceId: string | null): void {
    if (spaceId === this.hovered) return;
    this.hovered = spaceId;
    this.fillTag();
    this.wake();
  }

  // Nome della casella e, sotto, il prezzo o di chi è.
  private fillTag(): void {
    const id = this.hovered ?? this.selected;
    const space = id ? board.spaces.find((sp) => sp.id === id) : null;
    if (!space) {
      this.tag.hidden = true;
      return;
    }
    const own = this.lastState?.ownership[space.id];
    const owner = own ? this.lastState!.players[own.owner] : null;
    let sub = '';
    if (owner) sub = t('board3d.ownedBy', { name: owner.name }) + (own!.houses ? ` · ${own!.houses === 5 ? t('space.hotel') : tn('space.houses',own!.houses)}` : '') + (own!.mortgaged ? ` · ${t('space.mortgaged')}` : '');
    else if ('price' in space) sub = t('board3d.forSale', { price: `${board.currency.symbol} ${space.price}` });
    this.tag.replaceChildren();
    const name = document.createElement('strong');
    name.textContent = spaceName(space.id);
    this.tag.append(name);
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      this.tag.append(small);
    }
    this.tag.style.setProperty('--c', owner ? playerColor(owner) : 'transparent');
    this.tag.dataset.tagSpace = space.id;
    this.tag.hidden = false;
  }

  private tagPoint = new THREE.Vector3();
  private placeTag(): void {
    if (this.tag.hidden) return;
    const tile = this.tiles.find((m) => m.userData.spaceId === this.tag.dataset.tagSpace);
    if (!tile) return;
    tile.getWorldPosition(this.tagPoint);
    this.tagPoint.y += 0.35;
    this.tagPoint.project(this.camera);
    const off = this.tagPoint.z > 1 || Math.abs(this.tagPoint.x) > 1.05 || Math.abs(this.tagPoint.y) > 1.05;
    this.tag.style.visibility = off ? 'hidden' : '';
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const pad = this.tag.offsetWidth / 2 + 6;
    const x = THREE.MathUtils.clamp((this.tagPoint.x + 1) * w / 2, pad, w - pad);
    const y = Math.max(this.tag.offsetHeight + 8, (1 - this.tagPoint.y) * h / 2);
    this.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }

  private disposed = false;

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    if (!this.disposed) this.onLost();
  };

  dispose(): void {
    this.container.closest('.game')?.classList.remove('cinema');
    this.disposed = true;
    this.fx.clear();
    this.popAnims.length = 0;
    for (const t of this.tokens) t.character.dispose();
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.eventFlag.remove();
    this.tag.remove();
    this.resetBtn.remove();
    this.city.dispose();
    this.projects.dispose();
    this.shops.dispose();
    this.fair.dispose();
    this.weather.dispose();
    this.studio?.dispose();
    this.detail.restore();
    document.removeEventListener('visibilitychange',this.visibility);
    this.meter?.dispose();
    this.properties?.dispose();
    this.baked?.dispose();
    this.faces?.dispose();
    this.rims?.dispose();
    this.lake?.dispose();
    disposeObjectTree(this.scene);
    this.scene.environment?.dispose();
    this.scene.environment = null;
    this.scene.clear();
    this.renderer.dispose();
    // restituisce subito il contesto WebGL al browser (altrimenti resta occupato fino alla pulizia della memoria)
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
