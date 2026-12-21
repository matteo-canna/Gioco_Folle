// Carica la grafica 3D solo quando serve (vista 3D o anteprima dei personaggi).
// Anche in 2D la presentazione iniziale usa le pedine 3D quando disponibili.
type Module3D = typeof import('./three/index');
let pending: Promise<Module3D> | null = null;

export function load3d(boardId?: string): Promise<Module3D> {
  if (!pending) {
    pending = import('./three/index');
    // chi usa il 3D lo ritrova anche offline: il service worker ne salva una copia
    pending
      .then(() => {
        if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage('salva-3d'));
      })
      .catch(() => {});
    // se il download fallisce (per esempio offline) si potrà riprovare
    pending.catch(() => (pending = null));
  }
  if (!boardId) return pending;
  return pending.then(async (mod) => {
    await mod.loadDiorama(boardId);
    return mod;
  });
}
