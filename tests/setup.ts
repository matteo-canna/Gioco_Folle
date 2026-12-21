// Banco di prova dei test: molti test del motore usano le caselle del tabellone classico
// ("periferia-1", "lungolago-2"…). Da dicembre 2026 quel tabellone non si sceglie più nel gioco
// ma resta tra quelli di prima, quindi i test lo caricano prima di tutto il resto.
// I tre tabelloni nuovi hanno i loro test in tabelloni-illustrati.test.ts.
import { setBoard } from '../src/data';

setBoard('citta');

// Regole della campagna (progetti e catene): nel gioco si caricano a parte con ensureCityRules(),
// nelle prove subito.
import '../src/engine/cityRules';
import '../src/engine/seatRules';

// Inglese, spagnolo e diorami 3D: nel gioco arrivano a parte, nelle prove sono pronti da subito.
import { loadLang } from '../src/i18n';
import { loadDiorama } from '../src/ui/three/diorama';

await Promise.all([loadLang('en'), loadLang('es'), loadDiorama('lago'), loadDiorama('alpi'), loadDiorama('venti')]);
