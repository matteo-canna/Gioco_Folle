# Bilanciamento per 2, 5, 6 e 8 giocatori (vantaggio del primo posto)

Estensione di [`docs/bilanciamento-ciclo-3.md`](bilanciamento-ciclo-3.md), che aveva misurato 3 e 4 giocatori. Qui vengono misurate le partite a **2, 5, 6 e 8 giocatori** nella partita classica (bonus di posto standard **+30 Ƒ**), con le regole di città (**progetti + catene** con bonus +30 Ƒ) e con la correzione introdotta nel ciclo 3 (**progetti + catene + bonus doppio +60 Ƒ**).

## Metodo

- Comando usato: `npm run primo-posto -- --semi 200 --giocatori 2,5,6,8 --varianti classica,campagna,bonus60` (`scripts/primo-posto.ts`).
- Per ogni riga: **200 semi fissi × 3 città** (Lago dell'Imbarcadero, Passo Alpino, Isola dei Venti) = **600 partite per riga** (7.200 partite in totale).
- Profili dei computer a rotazione (livelli e caratteri ruotati tra i posti a ogni seme), limite massimo di **150 giri** oltre il quale la partita conta come "senza vincitore".
- **Margine di errore (intervallo di confidenza al 95%)** per la quota del posto 0 su \(N \approx 600\) partite concluse: \(1{,}96 \times \sqrt{p_0(1 - p_0) / N}\), dove \(p_0 = 1 / n\) è la quota equa attesa:
  - 2 giocatori (\(p_0 = 50{,}0\%\)): **±4,0 punti**
  - 5 giocatori (\(p_0 = 20{,}0\%\)): **±3,2 punti**
  - 6 giocatori (\(p_0 = 16{,}7\%\)): **±3,0 punti**
  - 8 giocatori (\(p_0 = 12{,}5\%\)): **±2,6–2,7 punti**

---

## Risultati — 2 giocatori (atteso 50,0%, margine ±4,0 punti)

| Variante | Partite | Concluse | Senza vincitore | Posto 0 (scarto) | Vittorie per posto | Giri (mediana / 95°) | Versamenti/partita |
|---|---|---|---|---|---|---|---|
| **Classica (+30 Ƒ)** | 600 | 594 | 6 (1,0%) | **47,6%** (−2,4) | 283 / 311 (47,6% / 52,4%) | 54 / 96 | 0,0 |
| **Città (+30 Ƒ)** | 600 | 592 | 8 (1,3%) | **47,1%** (−2,9) | 279 / 313 (47,1% / 52,9%) | 45 / 81 | 7,5 |
| **Città + bonus +60 Ƒ** | 600 | 588 | 12 (2,0%) | **44,4%** (**−5,6**) | 261 / 327 (44,4% / 55,6%) | 45 / 80 | 7,5 |

**Osservazione**: a 2 giocatori nella partita classica e in Città (+30 Ƒ) lo scarto resta dentro il rumore statistico (±4,0 punti). Con il bonus raddoppiato a **+60 Ƒ**, invece, lo squilibrio supera il margine di errore (**−5,6 punti**): chi parte per secondo vince il **55,6%** contro il **44,4%** del primo.

---

## Risultati — 5 giocatori (atteso 20,0%, margine ±3,2 punti)

| Variante | Partite | Concluse | Senza vincitore | Posto 0 (scarto) | Vittorie per posto | Giri (mediana / 95°) | Versamenti/partita |
|---|---|---|---|---|---|---|---|
| **Classica (+30 Ƒ)** | 600 | 598 | 2 (0,3%) | **23,2%** (+3,2) | 139 / 104 / 112 / 116 / 127 | 42 / 84 | 0,0 |
| **Città (+30 Ƒ)** | 600 | 597 | 3 (0,5%) | **21,4%** (+1,4) | 128 / 124 / 115 / 110 / 120 | 41 / 76 | 11,4 |
| **Città + bonus +60 Ƒ** | 600 | 598 | 2 (0,3%) | **21,2%** (+1,2) | 127 / 108 / 124 / 114 / 125 | 42 / 75 | 11,2 |

**Osservazione**: a 5 giocatori il posto 0 nella classica arriva esattamente al bordo del margine (+3,2 punti su ±3,2), mentre l'ultimo posto (5°) ottiene il 21,2%. In Città (sia +30 Ƒ sia +60 Ƒ) tutti i posti sono ben allineati dentro il rumore.

---

## Risultati — 6 giocatori (atteso 16,7%, margine ±3,0 punti)

| Variante | Partite | Concluse | Senza vincitore | Posto 0 (scarto) | Vittorie per posto | Giri (mediana / 95°) | Versamenti/partita |
|---|---|---|---|---|---|---|---|
| **Classica (+30 Ƒ)** | 600 | 598 | 2 (0,3%) | **18,4%** (+1,7) | 110 / 101 / 100 / 94 / 112 / 81 | 39 / 74 | 0,0 |
| **Città (+30 Ƒ)** | 600 | 599 | 1 (0,2%) | **18,9%** (+2,2) | 113 / 101 / 92 / 106 / 91 / 96 | 37 / 69 | 13,0 |
| **Città + bonus +60 Ƒ** | 600 | 598 | 2 (0,3%) | **16,4%** (−0,3) | 98 / 83 / 110 / 100 / 101 / 106 | 37 / 68 | 12,8 |

**Osservazione**: a 6 giocatori la classica è dentro il margine (+1,7 punti; il 6° posto è il più basso al 13,5%). Con Città + bonus +60 Ƒ il posto 0 si centra esattamente sul valore equo (**16,4%** contro 16,7%) e anche il 6° posto sale al **17,7%**.

---

## Risultati — 8 giocatori (atteso 12,5%, margine ±2,6–2,7 punti)

| Variante | Partite | Concluse | Senza vincitore | Posto 0 (scarto) | Vittorie per posto | Giri (mediana / 95°) | Versamenti/partita |
|---|---|---|---|---|---|---|---|
| **Classica (+30 Ƒ)** | 600 | 598 | 2 (0,3%) | **14,0%** (+1,5) | 84 / 85 / 83 / 64 / 70 / 84 / 61 / 67 | 34 / 76 | 0,0 |
| **Città (+30 Ƒ)** | 600 | 599 | 1 (0,2%) | **14,5%** (+2,0) | 87 / 82 / 82 / 73 / 67 / 88 / 61 / 59 | 35 / 69 | 15,3 |
| **Città + bonus +60 Ƒ** | 600 | 599 | 1 (0,2%) | **12,7%** (+0,2) | 76 / 71 / 78 / 70 / 72 / 94 / 68 / 70 | 34 / 67 | 15,3 |

**Osservazione**: anche a 8 giocatori la classica resta dentro il margine di errore (+1,5 punti, 34 giri mediani, solo lo 0,3% senza vincitore). Con Città + bonus +60 Ƒ il posto 0 è praticamente perfetto (**12,7%** contro 12,5%) e gli ultimi due posti salgono da ~10% a ~11,5%.

---

## Raccomandazione (nessuna regola classica modificata)

1. **Partita classica (2, 5, 6 e 8 giocatori): non toccare `SEAT_BONUS = 30`.** In tutte le configurazioni il vantaggio del primo posto resta entro il margine di errore (a 5 giocatori è sul bordo a +3,2 punti, ma l'ultimo posto è già sopra media al 21,2%): cambiare il bonus della classica non è giustificato dai dati.
2. **Partita Città (progetti + catene) a 5, 6 e 8 giocatori: mantenere il bonus raddoppiato (+60 Ƒ).** Conferma quanto visto a 3 e 4 giocatori nel ciclo 3: centra il posto 0 quasi al decimale (21,2% / 16,4% / 12,7%) e rialza leggermente gli ultimi posti senza aumentare le partite senza vincitore.
3. **Proposta per Matteo solo per 2 giocatori con Progetti accesi:** a 2 giocatori il bonus raddoppiato (+60 Ƒ) inverte il vantaggio oltre il rumore statistico (posto 0 al **44,4%** contro **55,6%** del posto 1, scarto −5,6 punti su ±4,0). Se Matteo approva, in futuro si può tenere il bonus a **+30 Ƒ** quando i giocatori sono 2 anche con i progetti accesi (dove il posto 0 è già 47,1%, dentro il margine). Nessuna modifica è stata applicata in questa PR.

## Limiti

- Le misure sono fatte con partite tra computer (livelli e caratteri a rotazione) su 600 partite per riga: le persone negoziano e gestiscono le aste in modo diverso.
- I 600 semi per riga offrono un margine di ±2,6–4,0 punti: differenze più piccole (1–2 punti) richiederebbero migliaia di partite per riga.
