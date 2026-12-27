import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vitest/config';
import { gameVersion } from './scripts/versione';

// Tutti i file di public/ (icone, personaggi 3D), con il percorso relativo.
function publicFiles(dir = 'public'): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? publicFiles(path) : [relative('public', path).split('\\').join('/')];
  });
}

// Alla build scrive il service worker con l'elenco dei file da tenere per giocare offline,
// e il file con le licenze delle librerie e dei contenuti inclusi.
function offline(): Plugin {
  return {
    name: 'gioco-folle-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      // subito in memoria: la pagina, il 2D e le figurine delle pedine. La grafica 3D (three.js) si salva
      // al primo utilizzo. La presentazione funziona anche con le figurine offline.
      const staticChunks = new Set<string>();
      const visit = (name: string) => {
        const chunk = bundle[name];
        if (!chunk || chunk.type !== 'chunk' || staticChunks.has(name)) return;
        staticChunks.add(name);
        chunk.imports.forEach(visit);
      };
      Object.values(bundle).forEach((c) => c.type === 'chunk' && c.isEntry && visit(c.fileName));
      // Tutti i pacchetti di lingua, le regole e gli esercizi restano disponibili offline.
      for(const c of Object.values(bundle)){
        if(c.type==='chunk' && Object.keys(c.modules).some(id=>/\/(i18n\/(en|es|packs|hyphensEn)\.ts|data\/cards[^/]*\.(en|es)\.json|engine\/(cityRules|beats|pace)\.ts|analysis\/forecast\.ts|ui\/(practice|direction|matchLoading)\.ts)$/.test(id)))visit(c.fileName);
      }
      const precache = Object.values(bundle)
        .filter((c) => (c.type === 'chunk' ? staticChunks.has(c.fileName) : !c.fileName.endsWith('.map')))
        .map((c) => c.fileName);
      const swPublic = publicFiles().filter((f) => f !== 'icone/anteprima.png');
      const files = ['./', ...precache, ...swPublic, 'licenze.txt'];
      const later = [
        ...Object.values(bundle).filter((c) => c.type === 'chunk' && !staticChunks.has(c.fileName)).map((c) => c.fileName),
      ];
      const template = readFileSync('src/sw.js', 'utf8');
      const hash = createHash('sha256').update(template);
      for (const [name, chunk] of Object.entries(bundle)) hash.update(name + ('code' in chunk ? chunk.code : String(chunk.source)));
      for (const f of swPublic) hash.update(f + statSync(join('public', f)).size);
      const version = hash.digest('hex').slice(0, 12);
      const sw = template
        .replace("'__VERSIONE__'", JSON.stringify(version))
        .replace('[/* __FILE__ */]', JSON.stringify(files))
        .replace('[/* __FILE_3D__ */]', JSON.stringify(later));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
      const licenses = [
        'Gioco Folle!: licenze dei contenuti e delle librerie incluse',
        '='.repeat(60),
        '',
        'Gioco Folle! (codice e contenuti originali), licenza MIT:',
        '',
        readFileSync('LICENSE', 'utf8').trim(),
        '',
        '-'.repeat(60),
        '',
        readFileSync('docs/fonts/titan-one.txt', 'utf8').trim(),
        ...['fraunces', 'plus-jakarta-sans', 'jetbrains-mono'].flatMap((font) => [
          font + ' (Fontsource Variable Latin), SIL Open Font License 1.1',
          readFileSync('docs/fonts/' + font + '.txt', 'utf8').trim(),
          '',
        ]),
        'three.js (motore 3D), licenza MIT:',
        '',
        readFileSync('node_modules/three/LICENSE', 'utf8').trim(),
        '',
        '-'.repeat(60),
        '',
        'Trystero (gioco online tra browser), licenza MIT:',
        '',
        readFileSync('node_modules/trystero/LICENSE', 'utf8').trim(),
        '',
        '-'.repeat(60),
        '',
        '@noble/secp256k1 (usato da Trystero), licenza MIT:',
        '',
        readFileSync('node_modules/@noble/secp256k1/LICENSE', 'utf8').trim(),
        '',
        '-'.repeat(60),
        '',
        'uqr (codice QR per collegare i telefoni), licenza MIT:',
        '',
        readFileSync('node_modules/uqr/LICENSE', 'utf8').trim(),
        '',
        '-'.repeat(60),
        '',
        'qr (lettore di codici QR con la fotocamera), licenza MIT:',
        '',
        readFileSync('node_modules/qr/LICENSE-MIT', 'utf8').trim(),
        '',
        '-'.repeat(60),
        '',
        "Pedine illustrate, icone, tabellone, testi, suoni e musica generativa sono originali di Gioco Folle!",
        '',
      ].join('\n');
      this.emitFile({ type: 'asset', fileName: 'licenze.txt', source: licenses });
    },
  };
}

const SIM_TESTS = [
  'tests/battute.test.ts',
  'tests/bot.test.ts',
  'tests/bot-levels.test.ts',
  'tests/carte-mappe.test.ts',
  'tests/invarianti.test.ts',
  'tests/invarianti-ciclo2.test.ts',
  'tests/invarianti-ciclo3.test.ts',
  'tests/motore-background.test.ts',
  'tests/previsione.test.ts',
  'tests/regole-extra.test.ts',
  'tests/replay-avanzato.test.ts',
  'tests/rete-ciclo3.test.ts',
  'tests/ripresa.test.ts',
  'tests/ritmo.test.ts',
  'tests/vista-privata.test.ts',
];

const testSuite = process.env.VITEST_SUITE;

export default defineConfig({
  // Percorso base per GitHub Pages (https://matteo-canna.github.io/Gioco_Folle/)
  base: '/Gioco_Folle/',
  plugins: [offline()],
  // Solo i valori invarianti vengono espansi. Le variabili dei temi restano dinamiche.
  css: { postcss: { plugins: [{
    postcssPlugin: 'costanti-grafiche',
    OnceExit(root) {
      const art = new Map<string,string>();
      root.walkDecls(/^--art-/, d => { art.set(d.prop, d.value); d.remove(); });
      if (!art.size) return;
      root.walkDecls(d => {
        d.value = d.value.replace(/var\((--art-[\w-]+)\)/g, (original, key) => art.get(key) ?? original);
      });
    },
  }] } },
  // motore in background (src/analysis/engineWorker.ts): modulo ES, così può caricare a parte le
  // regole della città come la pagina
  worker: { format: 'es' },
  // versione (cresce da sola a ogni unione su main, vedi scripts/versione.ts) e momento della build:
  // si mostrano in fondo alla pagina, così si vede subito se il sito o l'app sono aggiornati
  define: {
    __APP_VERSION__: JSON.stringify(gameVersion()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  test: {
    include: testSuite === 'sim' ? SIM_TESTS : ['tests/**/*.test.ts'],
    ...(testSuite === 'fast' ? { exclude: SIM_TESTS } : {}),
    pool: 'threads',
    testTimeout: 15_000,
    // i test del motore usano come banco di prova il tabellone classico (Città sul Lago): vedi tests/setup.ts
    setupFiles: ['tests/setup.ts'],
  },
});
