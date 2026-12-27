// Codice stanza da un QR o scritto a mano: il contenuto non è fidato, si accetta solo un codice ben fatto.
import { describe, expect, it } from 'vitest';
import { decodeQR } from 'qr/decode.js';
import { encode } from 'uqr';
import { codeFromQr, codeFromText } from '../src/ui/joinCard';
import { codeFromHash } from '../src/ui/onlineCode';
import { cameraProblem } from '../src/ui/qrScanner';

describe('codice stanza', () => {
  it('legge il codice dal link del QR, da qualunque sito del gioco', () => {
    expect(codeFromQr('https://matteo-canna.github.io/Gioco_Folle/#tavolo=ABC234')).toBe('ABC234');
    expect(codeFromQr('http://localhost:5173/?rete=locale#tavolo=abc234')).toBe('ABC234');
  });
  it('rifiuta tutto il resto', () => {
    for (const t of ['', 'ABC234', 'https://example.com', 'https://example.com/?tavolo=ABC234', 'https://x.y/#tavolo=ABC23', 'https://x.y/#tavolo=ABC2340', 'https://x.y/#tavolo=<img>', 'https://x.y/#tavolo=%', 'javascript:alert(1)', 'https://x.y/#trasferisci=ABC234'])
      expect(codeFromQr(t), t).toBeNull();
  });
  it('un link rovinato non ferma la pagina', () => expect(codeFromHash('#tavolo=%E0%A4%A')).toBeNull());
  it('a mano accetta minuscole, spazi e il link incollato', () => {
    expect(codeFromText(' abc-234 ')).toBe('ABC234');
    expect(codeFromText('https://x.y/#tavolo=ABC234')).toBe('ABC234');
    expect(codeFromText('ABC230')).toBeNull();
  });
  it('spiega perché la fotocamera non parte', () => {
    expect(cameraProblem('NotAllowedError')).toBe('denied');
    expect(cameraProblem('NotFoundError')).toBe('none');
    // browser senza fotocamera (navigator.mediaDevices assente)
    expect(cameraProblem('TypeError')).toBe('none');
    expect(cameraProblem('NotReadableError')).toBe('busy');
  });
  it('la libreria legge i QR che disegna il gioco', () => {
    const { data, size } = encode('https://matteo-canna.github.io/Gioco_Folle/#tavolo=ABC234', { border: 2, ecc: 'M' });
    const k = 6, w = size * k, px = new Uint8Array(w * w * 4).fill(255);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (data[Math.floor(y / k)][Math.floor(x / k)]) px.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3);
    expect(codeFromQr(decodeQR({ width: w, height: w, data: px }))).toBe('ABC234');
  });
});
