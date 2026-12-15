// Frasi della finestra degli account (accountView.ts), in tutte le lingue: si caricano con la
// finestra e non pesano sull'avvio.
import { getLang, type Params } from './index';

const TEXTS = {
  'me': ["Il mio account", "My account", "Mi cuenta"],
  'chip': ["Account: {name}. Cambia o crea un account", "Account: {name}. Switch or create an account", "Cuenta: {name}. Cambia o crea una cuenta"],
  'switch': ["Cambia", "Switch", "Cambiar"],
  'add': ["Account", "Accounts", "Cuentas"],
  'title': ["Account", "Accounts", "Cuentas"],
  'who': ["Chi gioca?", "Who's playing?", "¿Quién juega?"],
  'hint': ["Ognuno ha il suo personaggio, le sue impostazioni e la sua carriera, su questo dispositivo.", "Everyone has their own character, settings and career on this device.", "Cada uno tiene su personaje, sus ajustes y su carrera en este dispositivo."],
  'inUse': ["In uso", "In use", "En uso"],
  'new': ["Nuovo account", "New account", "Nueva cuenta"],
  'manage': ["Gestisci {name}", "Manage {name}", "Gestionar {name}"],
  'name': ["Nome", "Name", "Nombre"],
  'pinOptional': ["PIN (facoltativo, da 4 a 8 cifre)", "PIN (optional, 4 to 8 digits)", "PIN (opcional, de 4 a 8 cifras)"],
  'pinLabel': ["PIN", "PIN", "PIN"],
  'newPin': ["Nuovo PIN (da 4 a 8 cifre, vuoto per toglierlo)", "New PIN (4 to 8 digits, empty to remove it)", "Nuevo PIN (de 4 a 8 cifras, vacío para quitarlo)"],
  'pinAsk': ["Scrivi il PIN di {name}", "Enter {name}'s PIN", "Escribe el PIN de {name}"],
  'pinWrong': ["PIN sbagliato", "Wrong PIN", "PIN incorrecto"],
  'pinBad': ["Il PIN va da 4 a 8 cifre", "The PIN must be 4 to 8 digits", "El PIN debe tener de 4 a 8 cifras"],
  'pinNote': ["Il PIN evita di entrare per sbaglio nell'account di un altro: non protegge dati segreti.", "The PIN stops people entering someone else's account by mistake: it doesn't protect secret data.", "El PIN evita entrar por error en la cuenta de otro: no protege datos secretos."],
  'create': ["Crea ed entra", "Create and enter", "Crear y entrar"],
  'enter': ["Entra", "Enter", "Entrar"],
  'save': ["Salva", "Save", "Guardar"],
  'cancel': ["Annulla", "Cancel", "Cancelar"],
  'rename': ["Cambia nome", "Rename", "Cambiar nombre"],
  'setPin': ["Metti un PIN", "Add a PIN", "Poner un PIN"],
  'changePin': ["Cambia PIN", "Change PIN", "Cambiar PIN"],
  'removePin': ["Togli il PIN", "Remove PIN", "Quitar el PIN"],
  'delete': ["Elimina account", "Delete account", "Eliminar cuenta"],
  'deleteAsk': ["Eliminare {name}? Si perdono personaggio, impostazioni e traguardi di questo account.", "Delete {name}? This account's character, settings and achievements will be lost.", "¿Eliminar {name}? Se pierden el personaje, los ajustes y los logros de esta cuenta."],
  'deleteYes': ["Sì, elimina", "Yes, delete", "Sí, eliminar"],
  'nameTaken': ["C'è già un account con questo nome", "There's already an account with this name", "Ya hay una cuenta con este nombre"],
  'badName': ["Scrivi un nome", "Enter a name", "Escribe un nombre"],
  'full': ["Al massimo {n} account su un dispositivo", "At most {n} accounts on one device", "Como máximo {n} cuentas en un dispositivo"],
  'noSpace': ["Spazio finito sul dispositivo: non è cambiato niente", "The device is out of space: nothing changed", "El dispositivo no tiene espacio: no ha cambiado nada"],
  'error': ["Non si è potuto salvare: riprova", "Couldn't save: try again", "No se pudo guardar: inténtalo de nuevo"],
} as const;

export type AccountText = keyof typeof TEXTS;

export function at(key: AccountText, params: Params = {}): string {
  const i = Math.max(0, ['it', 'en', 'es'].indexOf(getLang()));
  return TEXTS[key][i].replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}
