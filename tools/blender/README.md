# Il Lago su Mac

La scena della prima mappa viene prodotta in Blender 4.5 LTS e letta da Three.js nella sola app sperimentale Lago Mac. La build desktop ordinaria e il sito non abilitano il laboratorio. Lo script usa Python e NumPy inclusi in Blender. Le sorgenti del rilievo si trovano in `src/ui/three/diorami/lago.json`. Le altre mappe conservano i loro modelli. Il file `trasporti.py` costruisce il convoglio, le attrezzature della ferrovia, il piroscafo e le barche a vela e a remi. Il file `borgo.py` costruisce il castello, il mulino e le case. Il file `paesaggio.py` costruisce la città, l'arco alpino e il bosco. Il file `tracciati.json` contiene le sedi degli alberi e il campionamento delle strade. Rigenerarlo con `node_modules/.bin/vite-node tools/blender/tracciati.ts` se cambiano i percorsi o la vegetazione di base.

## Ricostruire gli asset

Dalla radice del progetto, con le dipendenze npm installate, scegliere un percorso libero per il file Blender. La generazione aggiorna il GLB nel repository. Eventuali ritocchi manuali al file Blender vanno salvati in una copia separata.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python tools/blender/lago.py -- "$PWD/Lago-studio.blend"
node_modules/.bin/gltfpack -i src/ui/three/lake/desktop/lago.glb -o Lago-ottimizzato.glb -cc -kn -km -kv -vpf -vp 16 -vtf -vn 12 -vc 8
mv Lago-ottimizzato.glb src/ui/three/lake/desktop/lago.glb
VITE_LAGO_LAB=1 npm run build:desktop
```

Omettendo `-- "$PWD/Lago-studio.blend"` si produce solo il GLB. La compressione Meshopt mantiene le sagome, i nomi dei nodi e gli attributi usati dagli shader. La build di laboratorio include il decoder e il modello per l'uso offline.

## Coordinate e materiali

Una casella è larga un'unità. Per convertire il punto del gioco in coordinate Blender usare `(x, -z, y)`. Il piano idrico è a quota 0,09, il raggio dei binari è 3,54 e la testa delle rotaie è a quota 0,784. Il caricatore ricava dalla quota massima di Binari lo spostamento verticale per vapore e faro rispetto alla quota originaria di 0,974. Il modello del treno poggia già sulla nuova rotaia e il suo asse è a 0,832. Queste misure devono restare coerenti con le barche, la locomotiva e i riflessi.

| Nodo | Funzione |
| --- | --- |
| Castello | Il mastio, la corte e il corpo di guardia sono un solo oggetto. Le fughe seguono la quota della pietra nello shader. |
| Villaggio | Case, locanda, cappella, campanile e tende. I numeri dei lotti fanno riferimento a `houses` in `lago.json`. |
| Mulino | La torre sorge sulla riva a ovest, all'esterno della rotta del battello. La ruota idraulica nella baia resta gestita dal gioco. |
| Pale | Unica parte rigida rotante, orientata in Blender. Conservare posizione del perno e asse Z locale nel GLB. |
| Finestre | Le UV da 0 a 1 regolano l’accensione al crepuscolo. Da 2 a 3 indicano il movimento delle bandiere a partire dall’asta. |
| Vette | Rilievo continuo e cornici rocciose. La neve dipende da quota, pendenza ed esposizione. La trincea ferroviaria rispetta il raggio di 3,54. |
| Terrazze | Banchina, piattaforme della città, strutture portanti e tronchi. |
| Metropoli | Vetrate, illuminazione, ruota panoramica e guide luminose. Le UV delle vetrate hanno la scala di una finestra. Da 10 a 11 indicano luci, a 12 ruota, a 13 cabine verticali e a 14 passerella. Gli assi della ruota sono condivisi con `cityGlass`. |
| Bosco | Le UV regolano flessione al vento e tinta stagionale. Gli abeti innevati mantengono il colore sotto la neve. |
| Vulcano | Caldera, pendici erose e massi. Condivide le mappe di grana e rilievo con il ponte. |
| Lava | Il colore e le UV definiscono temperatura e scorrimento. |
| Ponte | Arcate, spalle e portali. Il ponte e il vulcano entrano nella proiezione solare statica in Ultra. |
| Binari e Traversine | Superfici distinte per acciaio, massicciata e legno. I segnali e i parapetti sopra la rotaia appartengono a Traversine per conservare la quota di riferimento. |
| Espresso | Un solo oggetto rotante sul centro del lago. U da 1 a 7 identifica le ruote per carrozza, V nel GLB indica la posizione dell’asse. U pari a 8 contrassegna le bielle, 9 le luci. Le carrozze seguono tangenti distanti 0,123 radianti. |
| Piroscafo, Regata, Brezza | I tre scafi ereditano le trasformazioni delle rotte. U pari a 1 marca le pale, da 2 a 3 la flessione delle vele, da 4 a 5 le bandiere, 9 le finestre. |
| Approdi | Sette barche in un’unica geometria statica. |
| Rive e Canneto | Ciottoli, vegetazione e steli mossi dal vento. |
| Cascate | Due gole con una vasca intermedia. Le UV oltre 8 identificano gli spruzzi. Le due foci sono riprese in `lakeWater` per collocare la schiuma e le onde. |
| Acqua | I canali RGB nei vertici rappresentano profondità, luce residua e vicinanza al vulcano. Conservare anche le UV. |

Il file Blender include il rilievo di riferimento dopo l’esportazione. Il gioco usa già lo stesso terreno, quindi il GLB esclude questa copia. I colori dei vertici incorporano le ombre di contatto ottenute lanciando raggi in Blender. L’editor mostra una superficie d’acqua di riferimento. Il vento, la schiuma, le colate e i riflessi vengono animati dal gioco. Il motore mantiene gli orari, i percorsi, le scie e il vapore. Lo shader in `desktop/materials.ts` anima raggi, bielle, pale e vele.

Il modulo `src/ui/three/lake/desktop/model.ts` carica i nodi in gruppo. Se i dati risultano incompleti o il file non si apre, resta visibile la scena integrata. I nuovi asset vanno tenuti fuori da `public`, cartella comune alle versioni desktop e web.

## Tabellone locale

La build sperimentale legge le 40 etichette del modello Torino da `src/data/torino.lab.json`. Il file rimane fuori da Git. In sua assenza rimangono i nomi delle tre mappe. Le voci seguono l’ordine delle caselle, con tipo, nome ed eventuale prezzo, importo o bonus. I dati dei salvataggi e le impostazioni del Mac non entrano nella build.
