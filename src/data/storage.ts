// Generic localStorage helpers for temporary demonstration persistence.
// Swap this module for an API-backed data layer when the real backend lands —
// hrStore.ts / financeStore.ts are the only callers, so nothing else changes.

export function loadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event("buhle-data-changed"));
    return true;
  } catch {
    return false;
  }
}

/** Writes without dispatching the change event. Used only for seeding empty
 * storage on first read (e.g. inside a useState lazy initializer), which runs
 * during React's render phase — dispatching a global event there is an
 * unsafe render-phase side effect (React: "Cannot update a component while
 * rendering a different component"). Explicit user-driven saves must
 * continue to use saveJson() so other mounted components pick up the change. */
export function saveJsonSilently<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
    window.dispatchEvent(new Event("buhle-data-changed"));
  } catch {
    // ignore — storage unavailable (private browsing, quota, etc.)
  }
}
