# Livelli e caratteri del computer

Partite di al massimo 60 giri (vince il patrimonio più alto). "Prima" è il gioco senza le modifiche del quinto ciclo, "dopo" è quello attuale: le due colonne usano **gli stessi semi**, diversi da quelli usati per tarare. Per rifare la misura: `npx tsx scripts/misura-computer.ts [partite] [seme dei caratteri] [seme dei livelli]`.

## Livelli

1400 partite a tre (facile, normale, difficile), con l'ordine al tavolo che cambia a ogni partita. Semi 1200000–1201399, margine di errore circa ±2,5 punti.

| Livello | Prima | Dopo |
|---|---|---|
| Facile | 208 (14,9%) | 254 (18,1%) |
| Normale | 401 (28,6%) | 385 (27,5%) |
| Difficile | 791 (56,5%) | 761 (54,4%) |

L'ordine facile, normale, difficile resta netto.

## Caratteri

1200 partite a cinque, un computer normale per carattere, a rotazione. Semi 1500000–1501199. In equilibrio perfetto ognuno vincerebbe il 20%; margine di errore circa ±2,3 punti. Le altre colonne sono medie per partita, dopo le modifiche.

| Carattere | Vittorie prima | Vittorie dopo | Proprietà comprate | Case costruite | Scambi |
|---|---|---|---|---|---|
| Equilibrato | 18,4% | 18,8% | 5,6 | 10,4 | 2,1 |
| Costruttore | 25,9% | 22,4% | 5,3 | 12,7 | 2,2 |
| Collezionista | 17,1% | 21,0% | 6,5 | 11,7 | 2,3 |
| Prudente | 16,4% | 18,3% | 4,9 | 10,0 | 2,0 |
| Mercante | 22,2% | 19,5% | 5,6 | 10,2 | 2,2 |

La distanza tra il più forte e il più debole passa da 9,5 a 4,1 punti.

Ognuno resta riconoscibile: il **Costruttore** costruisce più case di tutti, il **Collezionista** compra circa una via in più degli altri, il **Prudente** compra meno e resta in prigione quando conviene, il **Mercante** rischia di più per chiudere uno scambio, l'**Equilibrato** sta nel mezzo.

## Trattative

Stesse 1200 partite a cinque.

| Per partita | Prima | Dopo |
|---|---|---|
| Proposte di scambio | 6,3 | 5,4 |
| Scambi accettati | 4,5 | 5,4 |

Tra computer le proposte vengono sempre accettate, perché chi propone conosce già la soglia dell'altro. Con le persone restano rifiuti e controproposte.

Un computer propone una via più soldi, o due vie contro una, solo se poi gli restano i soldi per costruire una casa in ogni via del quartiere (al Mercante bastano due terzi).
