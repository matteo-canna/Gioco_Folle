// Scrive la versione calcolata da git (scripts/versione.ts) nei file dell'app per Mac prima della
// build, così il Mac mostra lo stesso numero del gioco ("Informazioni su Gioco Folle!", Finder).
// Usato solo dalla CI (mac.yml): le modifiche non vengono salvate nel repository.
//   npx vite-node scripts/scrivi-versione.ts            → scrive i file e stampa la versione
//   npx vite-node scripts/scrivi-versione.ts -- --stampa → stampa e basta
import { readFileSync, writeFileSync } from 'node:fs';
import { gameVersion } from './versione';

const version = gameVersion();

if (!process.argv.includes('--stampa')) {
  const conf = new URL('../src-tauri/tauri.conf.json', import.meta.url);
  writeFileSync(conf, readFileSync(conf, 'utf8').replace(/("version":\s*)"[^"]*"/, `$1"${version}"`));
  const cargo = new URL('../src-tauri/Cargo.toml', import.meta.url);
  writeFileSync(cargo, readFileSync(cargo, 'utf8').replace(/^version = "[^"]*"/m, `version = "${version}"`));
}
console.log(version);
