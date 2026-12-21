// Movimento ridotto: la scelta fatta nelle impostazioni del gioco (attributo data-motion della pagina)
// vince su quella del dispositivo. Senza dipendenze, così lo usa anche la parte 3D.
let media:MediaQueryList|undefined;
export function motionReduced(): boolean {
  const m = document.documentElement.dataset.motion;
  if (m === 'ridotto') return true;
  if (m === 'pieno') return false;
  // matches segue le variazioni di sistema anche se riusiamo la stessa query.
  media??=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  return media?.matches ?? false;
}
