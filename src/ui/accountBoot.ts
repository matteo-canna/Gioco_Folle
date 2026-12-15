// Primo modulo caricato dal gioco: prepara gli account (accounts.ts) prima che gli altri moduli
// leggano le preferenze, così personaggio, impostazioni e traguardi sono già quelli dell'account in uso.
import { finishSwitch } from '../progression/accounts';

try {
  finishSwitch(localStorage);
} catch {
  /* archivio non disponibile (navigazione privata): si gioca lo stesso */
}
