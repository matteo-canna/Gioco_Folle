# Le pedine

Le pedine del gioco sono 20 personaggi illustrati, originali di Gioco Folle!: banchiere, poliziotto,
ladro, muratore, signora con l'ombrellino, detective, sindaco, pilota, chef, dottoressa, uomo d'affari,
postino, giornalista, aviatore, pompiere, atleta, capitano di nave, mago, pasticcera e giardiniere.
Dal 11 dicembre 2026 sostituiscono tutte le pedine precedenti (avventurieri KayKit, robottino, gatto,
astronauta e le 30 pedine da collezione), per scelta di Matteo.

## I file

Ogni pedina è un'immagine WebP con lo sfondo trasparente in `public/pedine/<id>.webp` (circa
240×330 pixel, 15-20 KB). Sono ritagliate dal foglio originale con 20 figure in griglia 5×4: lo sfondo
si toglie con `rembg` (modello `isnet-general-use`) e l'immagine si stringe attorno alla figura.
Il banchiere è stato ritoccato a mano per distinguerlo da mascotte famose: giacca verde, nastro del
cilindro dorato, fascia blu con bordi d'oro, occhiali tondi al posto del monocolo, baffi castani e la
Ƒ dei foulbucks sul sacco.

## Dove si vedono

- Scelta della pedina (`src/ui/lookPicker.ts`): tessere con la figurina e anteprima grande su un
  piedistallo del colore del giocatore.
- Tabellone 2D (`renderBoard` in `src/ui/view.ts`): la figurina sopra un dischetto del colore del
  giocatore, con la sigla in un angolo per chi non distingue i colori.
- Vista 3D e anteprima nel selettore. `src/ui/three/puppet.ts` costruisce un modello per
  personaggio con un unico `SkinnedMesh` e 15 ossa. Il busto, gli arti, la testa, gli occhi e la
  bocca si muovono in `characters3d.ts`. Ciascuna professione ha un ritmo e un accessorio.
  La pedina corre sui tratti lunghi, rallenta prima di arrivare e reagisce a incassi, pagamenti,
  costruzioni e carte. Con il movimento ridotto le pose cambiano senza transizioni.
- Nel selettore 3D puoi attivare copricapo, mantello e accessorio e scegliere la basetta. Le
  illustrazioni 2D restano invariate. Se WebGL non è disponibile il selettore mostra la figurina.

## Personaggi rifatti dai disegni

Dottoressa, capitano, muratore e ladro (24 dicembre 2026, prova prima degli altri 16) non usano più
`puppet.ts`: stanno in `src/ui/three/cast/`, un file per personaggio.

- `sculpt.ts`: superfici modellate (anelli, tubi, blocchi morbidi, toppe) in un'unica `SkinnedMesh`,
  con vertici legati a più ossa: gomiti, ginocchia e orli si piegano senza spezzarsi.
- `body.ts`: anatomia regolabile, volto con espressioni, mani, scarpe, abiti e accessori della collezione.
- `performer.ts`: ogni posa indica dove vanno mani e piedi, `limb.ts` piega braccia e gambe di conseguenza.
- Ogni file definisce anche `gait` e `walk` (camminata), `habit` (gesto d'attesa) e `acts` (reazioni).

Sul tabellone il modello ha meno triangoli che nell'anteprima (`detail`). Per aggiungerne uno basta un
file come `muratore.ts` e la voce in `cast/index.ts`; i personaggi assenti continuano con `puppet.ts`.

## Partite e profili vecchi

Un aspetto con una pedina che non esiste più (per esempio `knight` o `char_samurai`) riceve la pedina
illustrata del suo posto e tiene il colore (`appearanceOf` in `src/ui/characters.ts`, `loadLooks` in
`lookPicker.ts`, `cleanLook` per il gioco online). I campi `hat`, `cape`, `item` e `baseStyle` di `Appearance` descrivono gli
accessori 3D. La rete accetta solo le opzioni previste. I vecchi campi `finish` e `accentColor`
rimangono leggibili.

## Modalità Eroi

Ogni pedina ha l'abilità più affine al suo mestiere (`CHARACTER_TO_HERO` in `src/engine/heroes.ts`):
per esempio il banchiere ha "Contabile", il muratore "Mastro muratore", il ladro "Fiuto d'affari".

## Aggiungerne una

1. Mettere l'immagine trasparente in `public/pedine/<id>.webp`.
2. Aggiungere `[id, emoji]` a `PIECES` in `src/ui/characters.ts`.
3. Aggiungere il nome `char.<id>` in `src/i18n/it.ts`, `en.ts` ed `es.ts`.
4. Aggiungere colori, copricapo, oggetto e ritmo in `src/ui/three/puppet.ts`.
5. Scegliere l'abilità in `CHARACTER_TO_HERO`.

`tests/pedine.test.ts` controlla che ogni pedina abbia immagine, nome e abilità.
