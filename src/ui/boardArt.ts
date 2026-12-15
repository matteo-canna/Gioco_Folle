// Le illustrazioni dei tabelloni (il centro, raddrizzato dalle immagini di Matteo).
// Servono alla scelta del tabellone, al centro del tabellone 2D e al suolo della vista 3D.
import lagoArt from '../assets/images/board_lago.jpg';
import alpiArt from '../assets/images/board_alpi.jpg';
import ventiArt from '../assets/images/board_venti.jpg';
// Miniature 480×480 per le schede piccole (scelta del tabellone, diario della campagna): sul telefono
// la pagina iniziale scaricava tre immagini da 1024 px (900 KB) per mostrarle larghe 113 px.
import lagoMini from '../assets/images/board_lago_mini.webp';
import alpiMini from '../assets/images/board_alpi_mini.webp';
import ventiMini from '../assets/images/board_venti_mini.webp';

export const BOARD_ART: Record<string, string> = {
  lago: lagoArt,
  alpi: alpiArt,
  venti: ventiArt,
};

export const BOARD_THUMB: Record<string, string> = {
  lago: lagoMini,
  alpi: alpiMini,
  venti: ventiMini,
};

export function boardArt(id: string): string | undefined {
  return BOARD_ART[id];
}

export function boardThumb(id: string): string | undefined {
  return BOARD_THUMB[id] ?? BOARD_ART[id];
}
