// Stampa le impronte delle partite classiche (vedi scripts/lib/impronte.ts).
import { goldenHashes } from './lib/impronte';
console.log(JSON.stringify(goldenHashes(), null, 1));
