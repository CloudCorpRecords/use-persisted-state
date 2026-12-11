// Versioned, cross-tab-synced persisted state. The core here is framework
// free with injected storage and event target, so every migration, corrupt
// data, quota, and storage-event case is testable in plain Node. The React
// hook in react.js is a thin useSyncExternalStore binding over this store.

const MARKER = "__reneturciosPersisted";

export function encodeEnvelope(value, version = 1, savedAt = Date.now()) {
  return JSON.stringify({ [MARKER]: 1, version, savedAt, value });
}

function resolveInitial(initial) {
  return typeof initial === "function" ? initial() : initial;
}

// Decode one raw storage string. Never throws for bad data; the status says
// exactly what happened so callers can decide instead of guessing.
//   ok              envelope at the current version
//   missing         nothing stored
//   corrupt         unparseable JSON, or a malformed envelope
//   migrated        older version (or legacy bare JSON, version 0) migrated
//   unmigrated      older version but no migrate function was given
//   migration-error migrate threw
//   future          stored by a NEWER version of the app; do not clobber it
export function decodeEnvelope(raw, { version = 1, migrate, initial } = {}) {
  const fallback = () => resolveInitial(initial);
  if (raw === null || raw === undefined) return { value: fallback(), status: "missing" };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { value: fallback(), status: "corrupt" }; }

  let storedVersion, value, savedAt;
  if (parsed && typeof parsed === "object" && parsed[MARKER] === 1) {
    if (!Number.isInteger(parsed.version) || !("value" in parsed))
      return { value: fallback(), status: "corrupt" };
    ({ version: storedVersion, value, savedAt } = parsed);
  } else {
    storedVersion = 0; // legacy: someone stored bare JSON under this key
    value = parsed;
  }
  if (storedVersion === version) return { value, status: "ok", storedVersion, savedAt };
  if (storedVersion > version) return { value: fallback(), status: "future", storedVersion, savedAt };
  if (typeof migrate !== "function")
    return { value: fallback(), status: "unmigrated", storedVersion, savedAt };
  try {
    return { value: migrate(value, storedVersion, version), status: "migrated", storedVersion, savedAt };
  } catch (error) {
    return { value: fallback(), status: "migration-error", storedVersion, savedAt, error };
  }
}

function defaultStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; } // SSR, blocked cookies
}

export function createPersistedStore(options = {}) {
  const { key, version = 1, migrate } = options;
  if (typeof key !== "string" || key === "") throw new TypeError("key must be a non-empty string");
  if (!Number.isInteger(version) || version < 1) throw new TypeError("version must be an integer >= 1");
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const eventTarget = options.eventTarget === undefined
    ? (typeof globalThis.addEventListener === "function" ? globalThis : null)
    : options.eventTarget;
  const now = options.now ?? Date.now;
  const initial = options.initial;

  let raw = null, lastError = null;
  if (storage) {
    try { raw = storage.getItem(key); } catch (e) { lastError = e; }
  }
  let decoded = decodeEnvelope(raw, { version, migrate, initial });
  let value = decoded.value;
  let status = storage ? decoded.status : "memory-only";
  if (decoded.error) lastError = decoded.error;
  const listeners = new Set();
  let snapshot = null;
  // What a server render would have produced: the initial value, always.
  // React uses this during hydration, then re-renders with the stored value,
  // so there is no hydration mismatch and no crash without localStorage.
  const serverSnapshot = Object.freeze(
    { value: resolveInitial(initial), status: "memory-only", lastError: null, key, version });

  function emit() { snapshot = null; for (const fn of [...listeners]) fn(); }
  function getState() {
    if (!snapshot) snapshot = Object.freeze({ value, status, lastError, key, version });
    return snapshot;
  }
  function persist() {
    if (!storage) return;
    try {
      storage.setItem(key, encodeEnvelope(value, version, now()));
      lastError = null;
    } catch (e) {
      lastError = e; // quota or privacy mode: in-memory value still updated
    }
  }
  // A migrated value is written back at the new version immediately, so the
  // migration runs once, not on every load. Corrupt, future, and unmigrated
  // data are left exactly as found until an explicit set.
  if (status === "migrated") persist();

  function set(next, { force = false } = {}) {
    if (status === "future" && !force)
      throw new Error(
        `"${key}" was stored by a newer version of this app; refusing to overwrite it. Pass { force: true } to override.`);
    value = typeof next === "function" ? next(value) : next;
    status = storage ? "ok" : "memory-only";
    persist();
    emit();
    return value;
  }
  function reset() {
    value = resolveInitial(initial);
    status = storage ? "missing" : "memory-only";
    if (storage) { try { storage.removeItem(key); lastError = null; } catch (e) { lastError = e; } }
    emit();
    return value;
  }
  // Cross-tab sync. Real storage events fire only in OTHER tabs; this handler
  // is exported on the store so it can be driven directly in tests.
  function handleStorageEvent(event) {
    if (!event || (event.key !== null && event.key !== key)) return false;
    if (event.key === null || event.newValue === null || event.newValue === undefined) {
      value = resolveInitial(initial); status = "missing"; emit(); return true;
    }
    const next = decodeEnvelope(event.newValue, { version, migrate, initial });
    if (next.status === "corrupt" || next.status === "migration-error")
      return false; // another tab wrote garbage; keep the good in-memory value
    value = next.value; status = next.status; emit(); return true;
  }
  if (eventTarget && storage) eventTarget.addEventListener("storage", handleStorageEvent);

  return {
    get: () => value, set, reset, getState, getSnapshot: getState, handleStorageEvent,
    getServerSnapshot: () => serverSnapshot,
    subscribe(fn) {
      if (typeof fn !== "function") throw new TypeError("listener must be a function");
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    destroy() {
      if (eventTarget) eventTarget.removeEventListener?.("storage", handleStorageEvent);
      listeners.clear();
    },
  };
}
export default createPersistedStore;
