// Versione del gioco e momento della build (scritti da vite.config.ts): cambiano a ogni pubblicazione,
// così chi gioca vede subito se ha la versione nuova. La versione cresce da sola a ogni unione su main
// (scripts/versione.ts); senza la storia di git resta quella di package.json.
import { version as packageVersion } from '../../package.json';
import { getLang } from '../i18n';

declare const __APP_VERSION__: string;
declare const __BUILD_TIME__: string;

export const appVersion: string = typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : packageVersion;

export function buildLabel(): string {
  const at = typeof __BUILD_TIME__ === 'string' ? new Date(__BUILD_TIME__) : null;
  if (!at || Number.isNaN(at.getTime())) return appVersion;
  const locale = getLang() === 'it' ? 'it-IT' : getLang() === 'es' ? 'es-ES' : 'en-GB';
  const when = at.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `${appVersion} (${when})`;
}
