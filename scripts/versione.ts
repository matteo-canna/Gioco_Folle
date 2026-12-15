// Numero di versione del gioco, calcolato da git: cresce da solo a ogni unione su main.
//
//   <maggiore>.<minore>.<n>
//
// - maggiore e minore vengono da package.json (si cambiano a mano solo per i salti grandi);
// - n è il numero di commit sulla linea principale (git rev-list --count --first-parent HEAD):
//   ogni PR unita aggiunge un commit di unione, quindi n sale di almeno 1 a ogni aggiornamento.
//
// Lo stesso commit dà sempre lo stesso numero, sia al sito (deploy.yml) sia all'app per Mac (mac.yml),
// così la versione mostrata nell'app e quella in versione.json della release coincidono.
// Senza la storia di git (copia senza .git o clone "shallow") resta la versione di package.json.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

function git(args: string[]): string | null {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

// Versione scritta in package.json (es. "0.2.3").
export function baseVersion(): string {
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version as string;
}

// Unisce la versione di base e il conteggio dei commit: "0.2.3" + 131 → "0.2.131".
export function composeVersion(base: string, commits: number | null): string {
  const [major = '0', minor = '0'] = base.split('.');
  if (commits === null || !Number.isInteger(commits) || commits < 1) return base;
  return `${major}.${minor}.${commits}`;
}

// Numero di commit sulla linea principale, o null se la storia non c'è (o è tagliata).
export function mainlineCommits(): number | null {
  if (git(['rev-parse', '--is-shallow-repository']) !== 'false') return null;
  const count = Number(git(['rev-list', '--count', '--first-parent', 'HEAD']));
  return Number.isInteger(count) && count > 0 ? count : null;
}

export function gameVersion(): string {
  return composeVersion(baseVersion(), mainlineCommits());
}
