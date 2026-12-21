import { currentChoice } from '../data';
import { getLang, spaceName } from './index';

// Nomi propri dei luoghi invariati come sulle carte. Le funzioni delle caselle
// sono tradotte. La chiave stabile mantiene la corrispondenza anche riordinando la mappa.
const captions: Record<string, string | readonly [string, string, string]> = {
  'lg-partenza': ['Via', 'Start', 'Salida'],
  'lg-pescatori-1': 'Reti',
  'lg-quartiere-1': ['Voci', 'News', 'Voces'],
  'lg-pescatori-2': 'Persico',
  'lg-tassa-1': ['Tassa', 'Fee', 'Tasa'],
  'lg-fermata-nord': ['Treno', 'Rail', 'Tren'],
  'lg-darsena-1': 'Barche',
  'lg-sorte-1': ['Carte', 'Cards', 'Cartas'],
  'lg-darsena-2': 'Gozzi',
  'lg-darsena-3': 'Cantiere',
  'lg-caserma': ['Visita', 'Visit', 'Visita'],
  'lg-bancarelle-1': 'Pane',
  'lg-acquedotto': ['Fonte', 'Water', 'Agua'],
  'lg-bancarelle-2': 'Mercato',
  'lg-bancarelle-3': 'Spezie',
  'lg-fermata-est': ['Funivia', 'Lift', 'Cable'],
  'lg-borgoantico-1': 'Campane',
  'lg-quartiere-2': ['Voci', 'News', 'Voces'],
  'lg-borgoantico-2': 'Torre',
  'lg-borgoantico-3': 'Chiesa',
  'lg-panchina': ['Vista', 'View', 'Vista'],
  'lg-passeggiata-1': 'Cigni',
  'lg-sorte-2': ['Carte', 'Cards', 'Cartas'],
  'lg-passeggiata-2': 'Caffè',
  'lg-passeggiata-3': 'Rose',
  'lg-fermata-sud': ['Vapore', 'Boat', 'Barco'],
  'lg-riviera-1': 'Camelie',
  'lg-riviera-2': 'Vela',
  'lg-centrale': ['Luci', 'Lights', 'Luces'],
  'lg-riviera-3': 'Ninfee',
  'lg-vai-in-caserma': ['Sbarco', 'Dock', 'Muelle'],
  'lg-castello-1': 'Vigne',
  'lg-castello-2': 'Cantina',
  'lg-quartiere-3': ['Voci', 'News', 'Voces'],
  'lg-castello-3': 'Bastioni',
  'lg-fermata-ovest': ['Molo', 'Pier', 'Muelle'],
  'lg-sorte-3': ['Carte', 'Cards', 'Cartas'],
  'lg-grandhotel-1': 'Lido',
  'lg-tassa-2': ['Multa', 'Fine', 'Multa'],
  'lg-grandhotel-2': 'Hotel',
  'al-partenza': ['Passo Alpino', 'Start', 'Salida'],
  'al-alpeggio-1': 'Apiario',
  'al-quartiere-1': ['Voci', 'News', 'Voces'],
  'al-alpeggio-2': 'Baita',
  'al-tassa-1': ['Dazio', 'Toll', 'Peaje'],
  'al-fermata-nord': ['Funivia', 'Lift', 'Cable'],
  'al-bosco-1': 'Mirtilli',
  'al-sorte-1': ['Sorte', 'Luck', 'Suerte'],
  'al-bosco-2': 'Erbe',
  'al-bosco-3': 'Segheria',
  'al-caserma': ['Visita', 'Visit', 'Visita'],
  'al-cunicoli-1': 'Miniera',
  'al-acquedotto': ['Acqua', 'Water', 'Agua'],
  'al-cunicoli-2': 'Forgia',
  'al-cunicoli-3': 'Carrello',
  'al-fermata-est': ['Trenino', 'Rail', 'Tren'],
  'al-malga-1': 'Malga',
  'al-quartiere-2': ['Voci', 'News', 'Voces'],
  'al-malga-2': 'Fienile',
  'al-malga-3': 'Mulino',
  'al-panchina': ['Campo', 'Camp', 'Campo'],
  'al-cascate-1': 'Ponte',
  'al-sorte-2': ['Sorte', 'Luck', 'Suerte'],
  'al-cascate-2': 'Terme',
  'al-cascate-3': 'Trota',
  'al-fermata-sud': ['Seggiovia', 'Chair', 'Silla'],
  'al-chalet-1': 'Chalet',
  'al-chalet-2': 'Piazza',
  'al-centrale': ['Energia', 'Power', 'Luz'],
  'al-chalet-3': 'Cervo',
  'al-vai-in-caserma': ['Valanga', 'Slide', 'Alud'],
  'al-laghi-1': 'Smeraldo',
  'al-laghi-2': 'Luna',
  'al-quartiere-3': ['Voci', 'News', 'Voces'],
  'al-laghi-3': 'Stelle',
  'al-fermata-ovest': ['Bus', 'Bus', 'Bus'],
  'al-sorte-3': ['Sorte', 'Luck', 'Suerte'],
  'al-cima-1': 'Pista',
  'al-tassa-2': ['Aiuti', 'Aid', 'Ayuda'],
  'al-cima-2': 'Vetta',
  've-partenza': ['Via', 'Start', 'Salida'],
  've-casebianche-1': 'Case',
  've-quartiere-1': ['Voci', 'News', 'Voces'],
  've-casebianche-2': 'Scala',
  've-tassa-1': ['Dazio', 'Toll', 'Peaje'],
  've-fermata-nord': ['Nord', 'North', 'Norte'],
  've-saline-1': 'Saline',
  've-sorte-1': ['Rosa', 'Wind', 'Rosa'],
  've-saline-2': 'Sale',
  've-saline-3': 'Vasche',
  've-caserma': ['Visita', 'Visit', 'Visita'],
  've-ulivi-1': 'Olio',
  've-acquedotto': ['Acqua', 'Water', 'Agua'],
  've-ulivi-2': 'Ulivi',
  've-ulivi-3': 'Cantina',
  've-fermata-est': ['Est', 'East', 'Este'],
  've-porticciolo-1': 'Pesce',
  've-quartiere-2': ['Voci', 'News', 'Voces'],
  've-porticciolo-2': 'Ostriche',
  've-porticciolo-3': 'Reti',
  've-panchina': ['Sole', 'Sun', 'Sol'],
  've-mulini-1': 'Maestrale',
  've-sorte-2': ['Rosa', 'Wind', 'Rosa'],
  've-mulini-2': 'Scirocco',
  've-mulini-3': 'Tramontana',
  've-fermata-sud': ['Sud', 'South', 'Sur'],
  've-grotte-1': 'Grotta',
  've-grotte-2': 'Cala',
  've-centrale': ['Vento', 'Gust', 'Aire'],
  've-grotte-3': 'Rupe',
  've-vai-in-caserma': ['Onda', 'Wave', 'Ola'],
  've-vigne-1': 'Vigna',
  've-vigne-2': 'Torre',
  've-quartiere-3': ['Voci', 'News', 'Voces'],
  've-vigne-3': 'Villa',
  've-fermata-ovest': ['Ovest', 'West', 'Oeste'],
  've-sorte-3': ['Rosa', 'Wind', 'Rosa'],
  've-puntafaro-1': 'Guardia',
  've-tassa-2': ['Tassa', 'Toll', 'Peaje'],
  've-puntafaro-2': 'Faro',
};

export function tileCaption(id: string): string {
  const caption = captions[id];
  if (!caption || currentChoice().custom || currentChoice().localNames) return spaceName(id);
  if (typeof caption === 'string') return caption;
  const lang = getLang();
  return caption[lang === 'it' ? 0 : lang === 'en' ? 1 : 2];
}

// Trattini morbidi (U+00AD) tra le sillabe dei nomi lunghi, in italiano e spagnolo: sulle caselle
// strette del telefono il nome va a capo come "Can-tiere", non "Cantier e". Il browser mostra il
// trattino solo dove va davvero a capo. Regole semplici: vocale|consonante+vocale ("Ca-me-lie") e
// tra due consonanti, tranne s+consonante, consonante+l/r/h e "gn" che vanno con la vocale dopo
// ("Ca-stel-lo", "Cen-tro", "Mon-ta-gna").
const VOWEL = /[aeiouàèéìíòóùú]/;
export function softHyphens(text: string): string {
  const lang = getLang();
  if (lang !== 'it' && lang !== 'es') return text;
  return text.replace(/\p{L}{6,}/gu, (word) => {
    const w = word.toLowerCase();
    const isV = (i: number) => VOWEL.test(w[i]);
    let out = word.slice(0, 2);
    for (let i = 2; i < w.length; i++) {
      const pair = (j: number) => w[j] !== w[j + 1] && (w[j] === 's' || 'lrh'.includes(w[j + 1]) || w[j] + w[j + 1] === 'gn');
      const breakHere = i <= w.length - 2 && (
        (isV(i - 1) && !isV(i) && isV(i + 1)) ||
        (isV(i - 1) && !isV(i) && !isV(i + 1) && isV(i + 2) && pair(i)) ||
        (!isV(i - 1) && !isV(i) && isV(i - 2) && (w[i - 1] === w[i] || !pair(i - 1))));
      out += (breakHere ? '­' : '') + word[i];
    }
    return out;
  });
}
