import { motionReduced } from './motion';

let nextFlight = 0;
let sequence = 0;

export function clearReactions() {
  document.getElementById('says')?.remove();
  nextFlight = sequence = 0;
}

export function reaction(message: string, name: string, color: string) {
  let box = document.getElementById('says');
  if (!box) {
    box = document.createElement('div');
    box.id = 'says';
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('aria-relevant', 'additions');
    document.body.append(box);
  }
  // chi costruisce sette case di fila lo dice una volta sola (le faccine si possono ripetere)
  const key = name + '\n' + message;
  if (message.length > 3 && [...box.children].some(e => (e as HTMLElement).dataset.key === key)) return;
  const still = motionReduced();
  const el = document.createElement('div');
  el.className = 'said';
  el.dataset.key = key;
  el.style.setProperty('--c', color);
  const words = document.createElement('span');
  words.textContent = message;
  const author = document.createElement('strong');
  author.textContent = name;
  el.append(words, author);
  const index = sequence++;
  el.dataset.size = message.length <= 3 ? 'icon' : message.length > 22 ? 'small' :
    ['large','medium','small'][index%3];
  box.dataset.still = String(still);
  while (box.children.length >= (still ? 2 : 4)) box.firstElementChild?.remove();
  box.append(el);
  if (still) {
    window.setTimeout(()=>el.remove(), 3500);
    return;
  }
  const now = performance.now();
  const delay = Math.min(3000, Math.max(0,nextFlight-now));
  nextFlight = now + delay + 950;
  const drift = index%2 ? '6vw' : '-6vw';
  const flight = el.animate([
    {transform:'translateY(105%) scale(.78)',opacity:0},
    {transform:'translateY(-15vh) scale(1.05)',opacity:1,offset:.18},
    {transform:'translate('+drift+',-72vh)',opacity:1,offset:.76},
    {transform:'translateY(-103vh) scale(.85)',opacity:0}
  ],{duration:4200,delay,fill:'both',easing:'linear'});
  flight.onfinish = () => el.remove();
}
