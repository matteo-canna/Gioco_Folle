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
- Vista 3D e anteprima nel selettore: un modello animato per ogni personaggio, costruito dal codice in
  `src/ui/three/cast/`. La pedina corre sui tratti lunghi, rallenta prima di arrivare e reagisce a
  incassi, pagamenti, costruzioni e carte. Con il movimento ridotto le pose cambiano senza transizioni.
- Nel selettore 3D puoi attivare copricapo, mantello e accessorio e scegliere la basetta. Le
  illustrazioni 2D restano invariate. Se WebGL non è disponibile il selettore mostra la figurina.

## I personaggi 3D

Dal 24 dicembre 2026 tutti i 20 personaggi hanno corpo, abiti, oggetti e movimenti propri, modellati sul
disegno. Ciascuno sta in un file di `src/ui/three/cast/`.

- `sculpt.ts`: superfici modellate (anelli, tubi, blocchi morbidi, toppe) in un'unica `SkinnedMesh`,
  con vertici legati a più ossa: gomiti, ginocchia e orli si piegano senza spezzarsi. `gloss` rende
  lucido un colore (vernice, metallo, vetro).
- `body.ts`: anatomia regolabile, volto con espressioni, mani, scarpe e accessori della collezione.
- `wardrobe.ts`: capi e dettagli ricorrenti (cappotti, camicie, cravatte, cappelli, occhiali, baffi, stivali).
- `performer.ts`: ogni posa indica dove vanno mani e piedi, `limb.ts` piega braccia e gambe di conseguenza.
- Ogni file definisce anche `gait` e `walk` (camminata), `habit` (gesto d'attesa), `acts` (reazioni) e
  `mood` (espressione a riposo).

Sul tabellone il modello ha meno triangoli che nell'anteprima (`detail`). Saluto fra vicini di casella,
cinque dopo uno scambio e sguardo ai dadi funzionano su tutte le mappe.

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
4. Modellarlo in `src/ui/three/cast/<id>.ts` (un buon esempio è `muratore.ts`) e aggiungerlo a `cast/index.ts`.
5. Scegliere l'abilità in `CHARACTER_TO_HERO`.

`tests/pedine.test.ts` controlla che ogni pedina abbia immagine, nome e abilità.
