// Thin React binding over the tested core. React is a peer dependency.
import React from "react";
import { createPersistedStore } from "./index.js";

// usePersistedState(key, initial, { version, migrate, storage, eventTarget })
// Returns [value, setValue, { status, lastError, reset, store }].
// SSR-safe: with no localStorage the store is memory-only, and the server
// snapshot is always the initial value, so hydration matches the server
// HTML and React then re-renders with the stored value.
// Options are read when the key first mounts; changing the key creates a
// fresh store and destroys the old one.
export function usePersistedState(key, initial, options = {}) {
  const optionsRef = React.useRef(options);
  const store = React.useMemo(
    () => createPersistedStore({ ...optionsRef.current, key, initial }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  React.useEffect(() => () => store.destroy(), [store]);
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const setValue = React.useCallback((next, opts) => store.set(next, opts), [store]);
  const reset = React.useCallback(() => store.reset(), [store]);
  return [state.value, setValue, { status: state.status, lastError: state.lastError, reset, store }];
}
export default usePersistedState;
