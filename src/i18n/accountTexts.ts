// Frasi della finestra degli account (accountView.ts), in tutte le lingue: si caricano con la
// finestra e non pesano sull'avvio.
import { getLang, type Params } from './index';

const TEXTS = {
  'me': ["Il mio account", "My account", "Mi cuenta"],
  'chip': ["Account: {name}. Cambia o crea un account", "Account: {name}. Switch or create an account", "Cuenta: {name}. Cambia o crea una cuenta"],
  'switch': ["Cambia", "Switch", "Cambiar"],
  'add': ["Apri", "Open", "Abrir"],
  'manageChip': ["Gestisci", "Manage", "Gestionar"],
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
  'cloudOn': ["Copia in rete, per ritrovare l'account e la partita su altri dispositivi", "Online copy, to find this account and your game on other devices", "Copia en la red, para encontrar la cuenta y la partida en otros dispositivos"],
  'cloudHint': ["Una copia cifrata va sui relay pubblici gratuiti già usati per il gioco online: senza il codice nessuno la trova né la legge. I relay non danno garanzie: la copia va su più relay e si rinnova a ogni cambiamento.", "An encrypted copy goes to the free public relays already used for online play: without the code nobody can find or read it. Relays give no guarantees: the copy goes to several of them and is renewed at every change.", "Una copia cifrada va a los relés públicos gratuitos que ya usa el juego en línea: sin el código nadie la encuentra ni la lee. Los relés no dan garantías: la copia va a varios y se renueva con cada cambio."],
  'codeTitle': ["Il codice del tuo account", "Your account code", "El código de tu cuenta"],
  'codeText': ["Con nome e codice ritrovi l'account su un altro telefono, tablet o computer. Salvalo nel portachiavi del telefono (si apre quando tocchi \"Ho salvato il codice\") o scrivilo da qualche parte: senza codice la copia in rete non si recupera.", "With your name and code you'll find this account on another phone, tablet or computer. Save it in your phone's password manager (it opens when you tap \"I've saved the code\") or write it down: without the code the online copy can't be recovered.", "Con el nombre y el código encuentras la cuenta en otro teléfono, tableta u ordenador. Guárdalo en el llavero del teléfono (se abre al tocar \"He guardado el código\") o anótalo: sin el código la copia en la red no se recupera."],
  'codeSaved': ["Ho salvato il codice", "I've saved the code", "He guardado el código"],
  'copy': ["Copia", "Copy", "Copiar"],
  'copied': ["Copiato", "Copied", "Copiado"],
  'codeLabel': ["Codice dell'account", "Account code", "Código de la cuenta"],
  'login': ["Ho già un account: entra con il codice", "I already have an account: sign in with the code", "Ya tengo una cuenta: entra con el código"],
  'loginGo': ["Entra", "Sign in", "Entrar"],
  'searching': ["Cerco il tuo account in rete…", "Looking for your account online…", "Busco tu cuenta en la red…"],
  'notFound': ["Non trovo nessun account con questo codice: controlla il codice e la connessione", "No account found with this code: check the code and your connection", "No encuentro ninguna cuenta con este código: revisa el código y la conexión"],
  'badCode': ["Il codice ha 20 lettere e cifre", "The code has 20 letters and digits", "El código tiene 20 letras y cifras"],
  'cloudStart': ["Attiva la copia in rete", "Turn on the online copy", "Activar la copia en la red"],
  'cloudShow': ["Mostra il codice", "Show the code", "Mostrar el código"],
  'cloudStop': ["Spegni la copia in rete", "Turn off the online copy", "Desactivar la copia en la red"],
  'cloudActive': ["Copia in rete attiva", "Online copy on", "Copia en la red activa"],
  'pulled': ["Aggiornato con l'ultima partita da un altro dispositivo", "Updated with your latest game from another device", "Actualizado con tu última partida de otro dispositivo"],
} as const;

export type AccountText = keyof typeof TEXTS;

export function at(key: AccountText, params: Params = {}): string {
  const i = Math.max(0, ['it', 'en', 'es'].indexOf(getLang()));
  return TEXTS[key][i].replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}
