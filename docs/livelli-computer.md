# Livelli e caratteri del computer

Misurato su partite da al massimo 60 giri (vince il patrimonio più alto), usando semi fissi di controllo (`scripts/misura-computer.ts`), separati dai semi usati durante la taratura (`scripts/livelli.ts`).

## Livelli (600 partite a 3, ordine a rotazione)

| Livello | Prima (semi 50000–50599) | Dopo (semi 70000–70599) |
|---|---|---|
| Facile | 101 (16,8%) | 136 (22,7%) |
| Normale | 160 (26,7%) | 176 (29,3%) |
| Difficile | 339 (56,5%) | 288 (48,0%) |

L'ordine **Facile < Normale < Difficile** resta chiaro e nettamente separato.

## Caratteri (600 partite a 5, tutti a livello Normale, a rotazione)

Atteso teorico: **20,0%** ciascuno (margine di errore al 95% su 600 partite: **±3,2 punti**). Medie per partita; il patrimonio è quello al giro 10.

### Prima (semi 200000–200599, scarto 7,5 punti: 17,2%–24,7%)

| Carattere | Vittorie | Proprietà comprate | Case costruite | Scambi | Patrimonio al giro 10 |
|---|---|---|---|---|---|
| Equilibrato | 17,5% | 5,51 | 9,45 | 1,80 | 1780 |
| Costruttore | 23,0% | 5,64 | 13,16 | 1,98 | 1805 |
| Collezionista | 17,7% | 6,58 | 10,17 | 1,97 | 1759 |
| Prudente | 17,2% | 4,83 | 9,68 | 1,35 | 1724 |
| Mercante | 24,7% | 5,41 | 12,29 | 2,02 | 1693 |

### Dopo (semi indipendenti 400000–400599, scarto 6,0 punti: 17,8%–23,8%)

| Carattere | Vittorie | Proprietà comprate | Case costruite | Scambi | Patrimonio al giro 10 |
|---|---|---|---|---|---|
| Equilibrato | 18,5% | 5,67 | 10,04 | 2,28 | 1757 |
| Costruttore | 19,0% | 5,17 | 10,85 | 2,13 | 1726 |
| Collezionista | 23,8% | 6,44 | 12,43 | 2,41 | 1739 |
| Prudente | 17,8% | 4,90 | 9,83 | 2,20 | 1756 |
| Mercante | 20,8% | 5,58 | 10,77 | 2,32 | 1761 |

Ogni carattere conserva un comportamento riconoscibile in partita: il **Collezionista** compra circa una via in più degli altri (6,44), il **Prudente** compra meno vie rischiose (4,90), resta in prigione quando conviene e protegge la cassa davanti agli affitti alti, il **Costruttore** risparmia per portare prima ogni quartiere a 3 case e salta fermate/servizi, il **Mercante** scende di più con la riserva per concludere scambi misti, e l'**Equilibrato** resta al centro.

## Trattative dei computer (A4, stesse 600 partite a 5)

| Metrica | Prima | Dopo |
|---|---|---|
| Proposte di scambio per partita | 6,38 | 5,67 |
| Scambi accettati per partita | 4,56 | **5,67** (+24%) |
| Tasso di accettazione | 71,5% | **100,0%** |
| Scambi solo contanti (totale) | 2593 | 1607 |
| Scambi via + contanti (totale) | 472 | **1063** (2,3×) |
| Scambi 2 vie contro 1 (totale) | 476 | **545** |
| Scambi reciproci (totale) | 289 | 187 |

Con CPU rallentata 6× (`npm run prestazioni:telefono`), `chooseBotAction` impiega **0,0 ms (p50) / 5,2 ms (p95)** contro una soglia di **50 ms**.
