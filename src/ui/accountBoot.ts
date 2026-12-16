// Primo modulo caricato dal gioco. Se un cambio di account (src/progression/accounts.ts) è rimasto a
// metà (gioco chiuso proprio in quel momento), i dati dell'account in uso sono ancora nel suo pacchetto:
// si finisce il cambio e si ricarica, così gli altri moduli leggono le preferenze giuste.
// Il controllo è scritto qui in breve per non caricare accounts.ts a ogni avvio.
try {
  const r = JSON.parse(localStorage.getItem('sdrogopoli-account') ?? 'null');
  if (r && typeof r.active === 'string' && localStorage.getItem('sdrogopoli-account-dati:' + r.active) !== null) {
    void import('../progression/accounts').then((m) => {
      m.finishSwitch(localStorage);
      location.reload();
    });
  }
} catch {
  /* archivio non disponibile (navigazione privata): si gioca lo stesso */
}
