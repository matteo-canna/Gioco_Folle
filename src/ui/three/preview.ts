import * as T from 'three';
import type { Appearance } from '../../engine';
import { motionReduced } from '../motion';
import { createCharacter, type Piece } from './characters3d';

export function createPreview(box: HTMLElement) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.1, 20);
  const sun = new T.DirectionalLight(0xffefd8, 2.45);
  sun.position.set(3, 5, 4);
  const back = new T.DirectionalLight(0xffecb4, 2.8);
  back.position.set(-4, 3, -4);
  scene.add(sun, back, new T.HemisphereLight(0xfafcff, 0xe9c5ad, 1.65));
  box.append(renderer.domElement);
  let piece: Piece | undefined, shown = '';
  let frame = 0, last = 0, time = 0;
  function paint(now: number) {
    if (!piece || !box.isConnected) return;
    const dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    time += dt;
    const still = motionReduced();
    piece.update(dt);
    piece.root.rotation.y = still ? -0.23 : Math.sin(time * 1.35 - 0.6) * 0.53;
    renderer.render(scene, camera);
    if (!still && !document.hidden) frame = requestAnimationFrame(paint);
  }
  function resize() {
    const w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 1.45, Math.max(3.35, 2.32 / camera.aspect));
    camera.lookAt(0, 0.81, 0);
    camera.updateProjectionMatrix();
    cancelAnimationFrame(frame);
    paint(performance.now());
  }
  const observer = new ResizeObserver(resize);
  observer.observe(box);
  document.addEventListener('visibilitychange', resize);
  function clear() {
    if (piece) {
      scene.remove(piece.root);
      piece.dispose();
    }
  }
  return {
    show(look: Appearance) {
      clear();
      piece = createCharacter(look, 1);
      // Cambiando personaggio si presenta: la sua firma sonora e un gesto di festa.
      if (shown && shown !== look.character) {
        piece.react('cheer');
        void import('../characterSounds').then((m) => m.playCharacterSound(look.character), () => undefined);
      }
      shown = look.character;
      scene.add(piece.root);
      time = 0;
      resize();
      box.classList.add('model-ready');
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', resize);
      clear();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      box.classList.remove('model-ready');
    },
  };
}
