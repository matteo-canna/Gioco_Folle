// Testi della partita sul telefono e della schermata d'ingresso col QR, nelle tre lingue
// (qui e non nei cataloghi, per non appesantire l'avvio).
import { getLang, type Lang, jailName } from '../../i18n';

const it = {
  table: 'Tavolo', mine: 'Le mie vie', trade: 'Scambio', players: 'Giocatori', menu: 'Menu', log: 'Tutte le mosse',
  nav: 'Sezioni della partita', close: 'Chiudi', news: 'Che cosa è successo', more: 'altre {n}', start: 'La partita comincia.',
  yourTurn: 'Tocca a te!', turnOf: 'Tocca a {name}', plays: 'Gioca {name}', moving: 'Si muove {name}', skip: 'Tocca qui per saltare il movimento',
  watch: 'Intanto puoi guardare le tue vie e i giocatori.', think: 'Sta decidendo la sua mossa.',
  youAre: 'Sei su {space}. Lancia i dadi per muoverti.', again: 'Hai fatto doppio: tiri un’altra volta',
  arrived: 'Sei su {space}', ownedBy: 'È di {name}: l’affitto è {amount}.', ownedMine: 'È una tua via.', free: 'Non c’è altro da fare qui.', canBuild: 'Puoi costruire sulle tue vie.', build: 'Costruisci',
  forSale: 'In vendita a {amount}', rent: 'Affitto {amount}', have: 'ne hai {n} su {total}', completes: 'completi il quartiere!', left: 'Ti restano {amount}', short: 'Ti mancano {amount}',
  buy: 'Compra per {amount}', auctionIt: 'Metti all’asta',
  auction: 'Asta: {space}', worth: 'Vale {amount}', highest: 'Offerta più alta', none: 'Nessuna', yourBid: 'Tocca a te: hai {amount}', bidTurn: 'Tocca a {name}', bid: 'Offri {amount}', pass: 'Passa',
  offers: '{name} ti propone uno scambio', considers: '{name} sta valutando la proposta', youGet: 'Ricevi', youGive: 'Dai', gets: 'Riceve {name}', gives: 'Dà {name}', nothing: 'niente',
  jail: 'Sei fermo a {jail}', jailTry: 'Tentativo {n} di {max}: con un doppio esci gratis.',
  debt: 'Devi {amount} a {name}', debtBank: 'Devi {amount} alla banca', debtCan: 'Vendendo o ipotecando puoi raccogliere {amount}.', debtNo: 'Anche vendendo tutto arrivi a {amount}. Prova a proporre uno scambio.', debtAuto: 'Ci pensa il gioco', debtPick: 'Oppure scegli tu:',
  advice: 'Consiglio del banchiere', undo: 'Annulla l’ultima mossa', chat: 'Frasi veloci', loans: 'Prestiti', dice: 'Dadi: {n}',
  cash: 'Contanti', wealth: 'Patrimonio', properties: 'Vie', noStreets: 'Non hai ancora nessuna via. Quando ti fermi su una casella libera puoi comprarla: la troverai qui.',
  full: 'Quartiere completo', of: '{n} di {total}', add: '+1 casa', addHotel: 'Palazzo', sell: 'Vendi', redeem: 'Riscatta', all: '+1 a tutte', missing: 'Manca', isFree: 'ancora libera', isOf: 'ce l’ha {name}', ask: 'Chiedi',
  notNow: 'Puoi costruire e vendere quando tocca a te.', openHint: 'Tocca una via per vedere la sua carta, ipotecarla o riscattarla.',
  stops: 'Fermate', services: 'Servizi', mortgaged: 'ipotecata',
  tradeWho: 'Con chi?', tradeGet: 'Che cosa chiedi', tradeGive: 'Che cosa dai', tradeMoney: 'Soldi', tradeEmpty: 'Nessuna via da scambiare.', tradeLess: 'Meno 10', tradeMore: 'Più 10', send: 'Proponi lo scambio', sendCounter: 'Manda la controproposta', fair: 'Suggerisci uno scambio giusto', tools: 'Altri aiuti',
  tradeWait: 'Puoi proporre uno scambio quando tocca a te, prima di lanciare i dadi o prima di finire il turno.', tradeNone: 'Non c’è nessuno con cui scambiare.', jailCards: 'Carte esci gratis (ne ha {n})', shares: 'Quote',
  view: 'Tabellone', flat: 'Dall’alto', solid: 'In 3D', camera: 'Inquadratura', follow: 'Segui', whole: 'Tutto', sky: 'Cielo', cinema: 'Guarda la città a tutto schermo', photo: 'Salva una foto', speed: 'Velocità', sound: 'Suoni', effects: 'Effetti', music: 'Musica',
  on: 'sì', off: 'no', compare: 'Confronta i giocatori', atlas: 'Mappa e andamento', settings: 'Impostazioni', game: 'Partita', style: 'Stile e obiettivi', seats: 'Gestisci i giocatori', save: 'Salva una copia', qr: 'Mostra il codice QR', report: 'Segnala un problema', copy: 'Copia', events: 'In città adesso',
  round: 'Giro {n}', roundOf: 'Giro {n} di {max}', pot: 'Piazza {amount}',
  secret: 'La tua mano',
  hi: 'Chi sei?', hiText: 'Scrivi il tuo nome e scegli la pedina.', name: 'Il tuo nome', piece: 'La tua pedina', pick: 'Tocca una pedina per sceglierla', taken: 'già presa da {name}', at: 'Al tavolo', ready: 'Sono pronto', change: 'Cambia nome o pedina', notReady: 'Aspettate, non sono pronto', wait: 'Tutto a posto, {name}!', waitText: 'La partita comincia appena chi ha aperto il tavolo preme “Inizia”. Tieni aperta questa pagina.', isReady: 'pronto', choosing: 'sta scegliendo', host: 'ha aperto il tavolo', you: 'tu', code: 'Stanza {code}', otherCode: 'Prova un altro codice', connecting: 'Mi collego al tavolo…', connectingText: 'Di solito bastano pochi secondi. Tieni il telefono vicino allo schermo che mostra il codice.', locked: 'Nome e pedina li ha scelti chi ha aperto il tavolo. Se va bene, premi “Sono pronto”.', privacy: 'Come si collegano i telefoni', leave: 'Esci dal tavolo', board: 'Si gioca su {board}',
};
type Texts = typeof it;
const en: Texts = {
  table: 'Table', mine: 'My streets', trade: 'Trade', players: 'Players', menu: 'Menu', log: 'All moves',
  nav: 'Game sections', close: 'Close', news: 'What just happened', more: '{n} more', start: 'The game begins.',
  yourTurn: 'Your turn!', turnOf: '{name}’s turn', plays: '{name} is playing', moving: '{name} is moving', skip: 'Tap here to skip the movement',
  watch: 'Meanwhile you can look at your streets and the players.', think: 'Deciding what to do.',
  youAre: 'You are on {space}. Roll the dice to move.', again: 'You rolled a double: roll again',
  arrived: 'You are on {space}', ownedBy: 'It belongs to {name}: rent is {amount}.', ownedMine: 'This street is yours.', free: 'Nothing else to do here.', canBuild: 'You can build on your streets.', build: 'Build',
  forSale: 'For sale at {amount}', rent: 'Rent {amount}', have: 'you own {n} of {total}', completes: 'completes the district!', left: 'You keep {amount}', short: 'You are {amount} short',
  buy: 'Buy for {amount}', auctionIt: 'Send to auction',
  auction: 'Auction: {space}', worth: 'Worth {amount}', highest: 'Highest bid', none: 'None', yourBid: 'Your bid: you have {amount}', bidTurn: '{name}’s bid', bid: 'Bid {amount}', pass: 'Pass',
  offers: '{name} offers you a trade', considers: '{name} is considering the offer', youGet: 'You get', youGive: 'You give', gets: '{name} gets', gives: '{name} gives', nothing: 'nothing',
  jail: 'You are held at {jail}', jailTry: 'Attempt {n} of {max}: a double gets you out for free.',
  debt: 'You owe {name} {amount}', debtBank: 'You owe the bank {amount}', debtCan: 'By selling or mortgaging you can raise {amount}.', debtNo: 'Even selling everything you reach {amount}. Try offering a trade.', debtAuto: 'Let the game do it', debtPick: 'Or choose yourself:',
  advice: 'Banker’s advice', undo: 'Undo the last move', chat: 'Quick phrases', loans: 'Loans', dice: 'Dice: {n}',
  cash: 'Cash', wealth: 'Net worth', properties: 'Streets', noStreets: 'You have no streets yet. When you land on a free space you can buy it: you will find it here.',
  full: 'District complete', of: '{n} of {total}', add: '+1 house', addHotel: 'Palace', sell: 'Sell', redeem: 'Pay off', all: '+1 on all', missing: 'Missing', isFree: 'still free', isOf: '{name} has it', ask: 'Ask',
  notNow: 'You can build and sell on your turn.', openHint: 'Tap a street to see its card, mortgage it or pay it off.',
  stops: 'Stops', services: 'Utilities', mortgaged: 'mortgaged',
  tradeWho: 'With whom?', tradeGet: 'What you ask for', tradeGive: 'What you give', tradeMoney: 'Money', tradeEmpty: 'No streets to trade.', tradeLess: '10 less', tradeMore: '10 more', send: 'Propose the trade', sendCounter: 'Send the counter-offer', fair: 'Suggest a fair trade', tools: 'More help',
  tradeWait: 'You can offer a trade on your turn, before rolling the dice or before ending the turn.', tradeNone: 'There is nobody to trade with.', jailCards: 'Get-out-free cards (has {n})', shares: 'Shares',
  view: 'Board', flat: 'From above', solid: 'In 3D', camera: 'Camera', follow: 'Follow', whole: 'Whole', sky: 'Sky', cinema: 'See the city full screen', photo: 'Save a photo', speed: 'Speed', sound: 'Sound', effects: 'Effects', music: 'Music',
  on: 'on', off: 'off', compare: 'Compare players', atlas: 'Map and trends', settings: 'Settings', game: 'Game', style: 'Style and goals', seats: 'Manage players', save: 'Save a copy', qr: 'Show the QR code', report: 'Report a problem', copy: 'Copy', events: 'In town now',
  round: 'Round {n}', roundOf: 'Round {n} of {max}', pot: 'Square {amount}',
  secret: 'Your hand',
  hi: 'Who are you?', hiText: 'Type your name and pick a piece.', name: 'Your name', piece: 'Your piece', pick: 'Tap a piece to choose it', taken: 'already taken by {name}', at: 'At the table', ready: 'I’m ready', change: 'Change name or piece', notReady: 'Wait, I’m not ready', wait: 'All set, {name}!', waitText: 'The game starts as soon as whoever opened the table presses “Start”. Keep this page open.', isReady: 'ready', choosing: 'choosing', host: 'opened the table', you: 'you', code: 'Room {code}', otherCode: 'Try another code', connecting: 'Connecting to the table…', connectingText: 'It usually takes a few seconds. Stay near the screen showing the code.', locked: 'Your name and piece were chosen by whoever opened the table. If that’s fine, press “I’m ready”.', privacy: 'How the phones connect', leave: 'Leave the table', board: 'Playing on {board}',
};
const es: Texts = {
  table: 'Mesa', mine: 'Mis calles', trade: 'Cambio', players: 'Jugadores', menu: 'Menú', log: 'Todas las jugadas',
  nav: 'Secciones de la partida', close: 'Cerrar', news: 'Qué ha pasado', more: '{n} más', start: 'Empieza la partida.',
  yourTurn: '¡Te toca!', turnOf: 'Le toca a {name}', plays: 'Juega {name}', moving: 'Se mueve {name}', skip: 'Toca aquí para saltar el movimiento',
  watch: 'Mientras tanto puedes mirar tus calles y los jugadores.', think: 'Está decidiendo su jugada.',
  youAre: 'Estás en {space}. Tira los dados para moverte.', again: 'Has sacado doble: tira otra vez',
  arrived: 'Estás en {space}', ownedBy: 'Es de {name}: el alquiler es {amount}.', ownedMine: 'Esta calle es tuya.', free: 'No hay nada más que hacer aquí.', canBuild: 'Puedes construir en tus calles.', build: 'Construir',
  forSale: 'En venta por {amount}', rent: 'Alquiler {amount}', have: 'tienes {n} de {total}', completes: '¡completas el barrio!', left: 'Te quedan {amount}', short: 'Te faltan {amount}',
  buy: 'Comprar por {amount}', auctionIt: 'Sacar a subasta',
  auction: 'Subasta: {space}', worth: 'Vale {amount}', highest: 'Oferta más alta', none: 'Ninguna', yourBid: 'Te toca: tienes {amount}', bidTurn: 'Le toca a {name}', bid: 'Ofrecer {amount}', pass: 'Pasar',
  offers: '{name} te propone un cambio', considers: '{name} está valorando la propuesta', youGet: 'Recibes', youGive: 'Das', gets: 'Recibe {name}', gives: 'Da {name}', nothing: 'nada',
  jail: 'Estás detenido en {jail}', jailTry: 'Intento {n} de {max}: con un doble sales gratis.',
  debt: 'Debes {amount} a {name}', debtBank: 'Debes {amount} al banco', debtCan: 'Vendiendo o hipotecando puedes reunir {amount}.', debtNo: 'Aun vendiéndolo todo llegas a {amount}. Prueba a proponer un cambio.', debtAuto: 'Que lo haga el juego', debtPick: 'O elige tú:',
  advice: 'Consejo del banquero', undo: 'Deshacer la última jugada', chat: 'Frases rápidas', loans: 'Préstamos', dice: 'Dados: {n}',
  cash: 'Efectivo', wealth: 'Patrimonio', properties: 'Calles', noStreets: 'Todavía no tienes calles. Cuando caigas en una casilla libre puedes comprarla: la encontrarás aquí.',
  full: 'Barrio completo', of: '{n} de {total}', add: '+1 casa', addHotel: 'Palacio', sell: 'Vender', redeem: 'Recuperar', all: '+1 en todas', missing: 'Falta', isFree: 'aún libre', isOf: 'la tiene {name}', ask: 'Pedir',
  notNow: 'Puedes construir y vender cuando te toque.', openHint: 'Toca una calle para ver su carta, hipotecarla o recuperarla.',
  stops: 'Paradas', services: 'Servicios', mortgaged: 'hipotecada',
  tradeWho: '¿Con quién?', tradeGet: 'Qué pides', tradeGive: 'Qué das', tradeMoney: 'Dinero', tradeEmpty: 'No hay calles para cambiar.', tradeLess: '10 menos', tradeMore: '10 más', send: 'Proponer el cambio', sendCounter: 'Enviar la contraoferta', fair: 'Sugerir un cambio justo', tools: 'Más ayuda',
  tradeWait: 'Puedes proponer un cambio cuando te toque, antes de tirar los dados o antes de terminar el turno.', tradeNone: 'No hay nadie con quien cambiar.', jailCards: 'Cartas para salir gratis (tiene {n})', shares: 'Cuotas',
  view: 'Tablero', flat: 'Desde arriba', solid: 'En 3D', camera: 'Cámara', follow: 'Seguir', whole: 'Todo', sky: 'Cielo', cinema: 'Ver la ciudad a pantalla completa', photo: 'Guardar una foto', speed: 'Velocidad', sound: 'Sonido', effects: 'Efectos', music: 'Música',
  on: 'sí', off: 'no', compare: 'Comparar jugadores', atlas: 'Mapa y evolución', settings: 'Ajustes', game: 'Partida', style: 'Estilo y objetivos', seats: 'Gestionar jugadores', save: 'Guardar una copia', qr: 'Mostrar el código QR', report: 'Informar de un problema', copy: 'Copiar', events: 'En la ciudad ahora',
  round: 'Vuelta {n}', roundOf: 'Vuelta {n} de {max}', pot: 'Plaza {amount}',
  secret: 'Tu mano',
  hi: '¿Quién eres?', hiText: 'Escribe tu nombre y elige una ficha.', name: 'Tu nombre', piece: 'Tu ficha', pick: 'Toca una ficha para elegirla', taken: 'ya la tiene {name}', at: 'En la mesa', ready: 'Estoy listo', change: 'Cambiar nombre o ficha', notReady: 'Esperad, no estoy listo', wait: '¡Todo listo, {name}!', waitText: 'La partida empieza en cuanto quien abrió la mesa pulse “Empezar”. Deja abierta esta página.', isReady: 'listo', choosing: 'eligiendo', host: 'abrió la mesa', you: 'tú', code: 'Sala {code}', otherCode: 'Prueba otro código', connecting: 'Conectando con la mesa…', connectingText: 'Suele tardar unos segundos. Quédate cerca de la pantalla que muestra el código.', locked: 'El nombre y la ficha los eligió quien abrió la mesa. Si te va bien, pulsa “Estoy listo”.', privacy: 'Cómo se conectan los móviles', leave: 'Salir de la mesa', board: 'Se juega en {board}',
};
const ALL: Record<Lang, Texts> = { it, en, es };
export type PhoneText = keyof Texts;

// Frase del telefono. In italiano "a" davanti a un nome che comincia per A diventa "ad".
export function px(key: PhoneText, p: Record<string, string | number> = {}): string {
  const lang = getLang();
  return (ALL[lang] ?? it)[key].replace(/( a )?\{(\w+)\}/g, (_, a: string | undefined, k: string) => {
    // la cifra non si stacca dalla moneta andando a capo
    const v = String(p[k] ?? (k === 'jail' ? jailName() : '')).replace(/Ƒ /g, 'Ƒ\u00a0');
    return (a ? (lang === 'it' && /^(<[^>]*>)*a/i.test(v) ? ' ad ' : a) : '') + v;
  });
}
