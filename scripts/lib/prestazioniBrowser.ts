// Ingresso per Chromium (scripts/prestazioni-telefono.ts): espone le misure alla pagina.
import { measurePerf } from './prestazioni';

(globalThis as unknown as { __perf: typeof measurePerf }).__perf = measurePerf;
