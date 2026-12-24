// Guardia contro le modifiche da un'altra scheda (B3).
// Ricorda l'ultimo testo letto o scritto da questa scheda per la chiave del salvataggio:
// se un'altra scheda manda avanti la partita, questa si accorge del conflitto e non sovrascrive
// le mosse più recenti di nascosto.
import type { StorageLike } from './safeStore';

export interface StorageEventLike {
  key: string | null;
  newValue: string | null;
}

export interface StorageEventTargetLike {
  addEventListener(type: 'storage', fn: (e: StorageEventLike) => void): void;
  removeEventListener(type: 'storage', fn: (e: StorageEventLike) => void): void;
}

export class SaveTabGuard {
  private known: string | null = null;
  private tracking = false;
  private conflict = false;

  constructor(readonly key: string) {}

  get conflicted(): boolean {
    return this.conflict;
  }

  remember(raw: string | null): void {
    this.known = raw;
    this.tracking = true;
    this.conflict = false;
  }

  reset(): void {
    this.known = null;
    this.tracking = false;
    this.conflict = false;
  }

  // Vero se un'altra scheda ha cambiato la chiave dopo l'ultima lettura/scrittura di questa scheda.
  hasConflict(store: StorageLike | null | undefined): boolean {
    if (this.conflict) return true;
    if (!this.tracking || !store) return false;
    let current: string | null;
    try {
      current = store.getItem(this.key);
    } catch {
      return false;
    }
    if (current !== this.known) {
      this.conflict = true;
      return true;
    }
    return false;
  }

  // Aggiorna lo stato quando arriva un evento 'storage' da un'altra scheda.
  onStorageEvent(key: string | null, newValue: string | null): boolean {
    if (key !== null && key !== this.key) return false;
    if (!this.tracking || newValue === this.known) return false;
    this.conflict = true;
    return true;
  }

  attachStorageListener(win: StorageEventTargetLike, onConflict: () => void): () => void {
    const handler = (e: StorageEventLike) => {
      if (this.onStorageEvent(e.key, e.newValue)) onConflict();
    };
    win.addEventListener('storage', handler);
    return () => win.removeEventListener('storage', handler);
  }
}
