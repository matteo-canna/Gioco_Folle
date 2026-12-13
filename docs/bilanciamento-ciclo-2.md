# Bilanciamento del ciclo 2

Numeri misurati il 13 dic 2026 in un contenitore cloud (Intel Xeon 2,1 GHz, 4 core, Node 22). Tutto si rifà con i comandi
indicati e gli stessi semi. Dati grezzi per Codex: `docs/laboratorio-ciclo-2.json`, `tests/fixtures/ciclo2/registri-campagna.json`.

## Campagna (C2): `npm run campagna -- 15 --controllo`

Un giocatore automatico semplice (compra, costruisce con riserva, finanzia il progetto della tappa) prova ogni tappa
15 volte con semi diversi. Serve a dire che ogni tappa si può completare e quali sono più dure, non quanto è brava una persona.

| Esito su 15 | Tappe |
|---|---|
| 9-15 | la maggior parte (capitoli 1-3, tappe 1-3 e 4 del Lago e del Passo) |
| 4-5 | `lago-5` (vincere al lago, 4/15), `venti-4` (patrimonio 2300 entro 16 giri, 5/15) |
| 2 | `alpi-2` (sopravvivere all'inverno con 900 Ƒ, 2/15): volutamente dura, è la tappa delle riserve |

Ogni tappa ha almeno un registro di completamento riproducibile (seme + mosse) in `registri-campagna.json`;
`campagna.test.ts` li rigioca tutti. Da guardare con persone vere: `alpi-2` potrebbe meritare 1000 Ƒ anche al posto 0.

## Previsione (C5): `npm run previsione`

Taratura sui semi 1-20, verifica sui semi da 501 (40 partite per città, giocatore passivo).

| Città | Valori reali dentro la banda 10-90%, a 1 giro / a 3 giri | Deficit medio previsto / osservato |
|---|---|---|
| Lago | 78,5% / 72,2% | 29,5 / 43 |
| Passo Alpino | 81,8% / 74,0% | 33,8 / 41 |
| Isola dei Venti | 80,8% / 72,2% | 34,5 / 46 |

La banda ideale conterrebbe l'80%: a 3 giri è un po' stretta e il deficit è sottostimato di circa un quarto
(le spese volontarie degli avversari non sono simulate). Va bene come avviso, non come promessa.

## Allenamento (C8)

12 esercizi: 9 hanno una scelta migliore netta con 32 campioni appaiati e 6 giri di orizzonte, 3 restano "si equivalgono"
(`lago-ipoteca`, `alpi-stazione-riserva`, `venti-porticciolo`): sono comunque utili, il gioco dice che è una scelta di stile.

## Laboratorio (C16): `npm run laboratorio -- --semi 100 --piani 30`

1.800 partite (900 classiche, 900 con progetti e catene) più 90 coppie per il confronto dei piani, 251 s.
Rapporto completo: [`laboratorio-ciclo-2.md`](laboratorio-ciclo-2.md). In sintesi:

- **Nessuna anomalia** in 1.980 partite: nessuna mossa del computer rifiutata dal motore, nessuna invariante violata
  (soldi interi, una casella un padrone, carte che non spariscono, scambi che conservano i soldi a parte gli interessi).
- Classica: durata mediana 47 giri (95°: 85), 4 partite su 900 senza vincitore entro 150 giri.
- Con progetti e catene: partite un po' più corte (44 giri, 95°: 78) e più varie (17,2 tipi di mossa contro 15,4),
  scambi e aste quasi uguali, 7 partite su 900 senza vincitore.
- Livelli: il difficile vince il 47,9% dei posti in classica e il 42,1% con le regole nuove; il facile 20,2% e 23,6%.
  Le regole nuove avvicinano un po' i livelli.

### Regressioni e punti da guardare

1. **Vantaggio del primo posto con le regole della campagna** (corretto in parte, 13 dic 2026).
   Causa misurata: nel giro 1 i posti 0 e 1 riempivano da soli la prima fase dei progetti (la più conveniente: 15-30 di
   dividendo per giro su 120-280 versati) e i posti 2 e 3 entravano solo verso il giro 8, a condizioni peggiori.
   Le catene non c'entrano (posto 0 come in classica). Correzione: **parte equa**, nel primo giro di ogni fase ognuno
   versa al massimo obiettivo ÷ giocatori che possono versare. Ora tutti e quattro entrano nel giro 1.
   Misura con `scratch` a 4 computer, 1.200 partite per variante (semi 1-400, tre città):

   | Regole | Vittorie del posto 0 (4 giocatori) | 3 giocatori (600 partite) |
   |---|---|---|
   | Classiche | 24,6% | 31,2% |
   | Campagna prima | 29,1% | 38,5% (300 partite) |
   | Campagna con parte equa | 28,0% | 32,4% |

   A 3 giocatori il vantaggio è sparito; a 4 resta circa 3 punti sopra la classica (l'errore della misura è circa
   1,3 punti). Quello che resta viene dai progetti con vie richieste (chi compra per primo può versare per primo) e
   dai dividendi molto redditizi (circa 3 volte il versato in una partita), che allungano il vantaggio di chi parte
   avanti. Prova scartata: dividendi al 60% (i computer smettono di versare e i progetti spariscono).
2. In classica a 2 giocatori il secondo posto vince di più (posto 0: 42,6%). È così anche su main (le partite classiche
   sono identiche, vedi `compatibilita-ciclo-2.md`): non dipende da questo ramo.

### Computer più furbi nei progetti (13 dic 2026)

Il valore di un versamento ora conta la quota di **tutti** i dividendi del progetto, anche delle fasi già chiuse
(prima contava solo la fase successiva, così chi arrivava dopo non entrava mai), e gli affitti più alti di ogni
fase che il versamento chiude. Confronto a 4 computer dello stesso livello, due col calcolo nuovo e due col vecchio
a posti alternati, progetti e catene accesi, 300 partite (semi 1-100, tre città):

| Livello | Vittorie calcolo nuovo | Vittorie calcolo vecchio |
|---|---|---|
| normale | 191 | 107 |
| difficile | 156 | 143 |

Provate e scartate (peggiori o uguali al calcolo nuovo): orizzonte di 25 giri invece di 15, orizzonte che cala col
passare dei giri, versare sempre il massimo, versare per togliere quota al rivale più ricco.

### Computer con e senza piani (C6)

90 coppie, 4 computer normali, regole della campagna: due con piani e due senza a posti alternati.

| | Con piani | Senza piani |
|---|---|---|
| Vittorie | 27,2% dei posti | 22,8% |
| Fallimenti | 131 su 180 | 139 su 180 |
| Contributi ai progetti | 850 | 0 |

Con i piani i computer vincono un po' di più e falliscono un po' meno; le partite durano 4 giri in più (46 contro 42)
perché i soldi messi nei progetti tornano come dividendi. Con 180 posti per parte la differenza delle vittorie
(4,4 punti) è indicativa ma non ancora sicura al 95%: servono circa 1.000 coppie per dirlo.
Il facile non usa i piani (sceglie sempre la via semplice): resta il livello per chi impara.

## Prestazioni (C17): `npm run prestazioni`

Vedi [`prestazioni-ciclo-2.md`](prestazioni-ciclo-2.md): scelta del computer p95 0,7 ms, previsione p95 2 ms,
salto nel replay p95 4,4 ms. Indice del replay 83 ms (mediana) all'apertura. Su telefono non misurato.
