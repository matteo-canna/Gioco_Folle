# Gioco Folle!

Gioco da tavolo digitale ispirato ai giochi di compravendita immobiliare. Nome, caselle, carte e grafica sono originali. Gratuito, senza pubblicità né server propri.

- Sito pubblico: https://matteo-canna.github.io/Gioco_Folle/
- Repository: https://github.com/matteo-canna/Gioco_Folle

## Comandi
- `npm ci` (o `npm install`) — installa le dipendenze
- `npm run dev` — avvia il gioco in locale
- `npm test` — esegue i test veloci del motore e dell'interfaccia
- `npm run test:all` — esegue tutta la suite (inclusi i test di simulazione)
- `npm run build` — controlla i tipi e crea la versione pubblicabile in `dist/`
- `npm run peso` — controlla il peso iniziale (gzip) della build in `dist/`
- `npm run e2e` — esegue i test nel browser con Playwright (dopo `npm run build`)
- `npm run build:desktop` — crea la build per l'app Mac in `dist-desktop/`
- `npm run build:itch` — crea `dist-itch/` con percorsi relativi e `gioco-folle-itch.zip` da caricare su itch.io (vedi [`docs/itch.md`](docs/itch.md))

## Struttura
- `src/engine/` — logica di gioco pura (nessun codice grafico)
- `src/ui/` — interfaccia e rendering (2D e 3D in `src/ui/three/`)
- `src/data/` — caselle, proprietà e carte in JSON (italiano, inglese e spagnolo)
- `src/i18n/` — testi completi nelle 3 lingue (`it.ts`, `en.ts`, `es.ts`)
- `src/net/` — gioco online peer-to-peer e telefoni come telecomandi
- `src/progression/` — profili, traguardi, account e salvataggi sicuri
- `tests/` ed `e2e/` — test unitari/simulazione (Vitest) e nel browser (Playwright)

## Documentazione
- Guida per contribuire e aprire una PR: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Stato del lavoro e decisioni prese: [`STATO.md`](STATO.md)
- Regolamento completo per i giocatori: [`docs/regolamento.md`](docs/regolamento.md)
- App per Mac da installare (senza gioco online): [`docs/app-mac.md`](docs/app-mac.md)
- Compiti pronti per un'altra IA e guida all'integrazione: [`docs/compiti-ia.md`](docs/compiti-ia.md)

## Crediti
- Pedine: 20 personaggi illustrati originali di Gioco Folle! (`public/pedine/`).

## Licenza
Il codice e i contenuti originali di Gioco Folle! sono distribuiti con licenza MIT (vedi [`LICENSE`](LICENSE)). three.js e Trystero restano sotto la loro licenza MIT.
