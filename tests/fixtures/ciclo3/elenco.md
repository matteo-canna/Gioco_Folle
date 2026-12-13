# Stati di prova del ciclo 3

Generati con `npm run stati` (semi fissi, sempre uguali). Caricali nel browser con `loadFixture(page, nome)` da `e2e/stati.ts`.

| Nome | Punto | Cosa mostra |
|---|---|---|
| `inizio` | roll | Partita appena iniziata: tocca alla persona lanciare i dadi. |
| `asta` | auction | Asta in corso: tocca alla persona offrire o passare. |
| `scambio-aperto` | trade | Un computer propone uno scambio alla persona: deve rispondere. |
| `carta` | cardChoice | Carta pescata con una scelta da fare. |
| `caserma` | roll | La persona è in Caserma e tocca a lei. |
| `costruzione` | endTurn | La persona ha un quartiere completo e può costruire. |
| `progetto-fase-0` | endTurn | Progetti cittadini: la prima fase di un progetto è in corso. |
| `progetto-fase-1` | roll | Progetti cittadini: un progetto con la prima fase completata e la seconda in corso. |
| `progetto-fase-2` | roll | Progetti cittadini: un progetto con due fasi completate e la terza in corso. |
| `progetto-fase-3` | roll | Un progetto cittadino completato (tutte e tre le fasi). |
| `catena-scelta` | chain | Catena di conseguenze: la persona deve scegliere. |
| `previsione-deficit` | endTurn | Previsione dei soldi: la persona rischia di finire sotto zero nei prossimi giri. |
| `debito` | debt | La persona è sotto zero: deve trovare i soldi o dichiarare fallimento. |
| `fallimento` | roll | Un giocatore è appena fallito. |
| `fine-ultimo-rimasto` | gameOver | Fine partita: vince chi resta, gli altri sono falliti. |
| `fine-giri` | gameOver | Fine partita allo scadere dei giri: vince il patrimonio più alto. |
| `fine-patrimonio` | gameOver | Fine partita: obiettivo di patrimonio raggiunto. |
| `fine-quartieri` | gameOver | Fine partita: obiettivo di quartieri completi raggiunto. |
| `otto-giocatori` | roll | Otto giocatori a metà partita (due persone e sei computer). |
| `replay-lungo` | gameOver | Partita lunga finita (1564 mosse): per il replay e i momenti chiave. |
| `campagna-in-corso` | roll | Campagna: prima tappa del Lago a metà partita. |
| `campagna-finita` | — | Campagna finita: tutte le tappe completate, nessuna tappa in corso. |
| `allenamento` | buy | Allenamento: esercizio lago-chiudi-pescatori, la persona deve scegliere. |
| `telefono-collegato` | roll | Stesso schermo con un telefono al posto 1: aprire il telefono con openPhone (serve la rete WebRTC). |
| `telefono-scollegato` | roll | Stesso schermo con un telefono al posto 1 che si è scollegato: il posto lo gioca lo schermo. |
