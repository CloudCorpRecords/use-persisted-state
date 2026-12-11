import type { PersistedOptions, PersistedStatus, PersistedStore } from "./index.js";
export declare function usePersistedState<T>(key: string, initial: T | (() => T), options?: Omit<PersistedOptions<T>, "key" | "initial">):
  [T, (next: T | ((prev: T) => T), opts?: { force?: boolean }) => T,
   { status: PersistedStatus; lastError: unknown; reset: () => T; store: PersistedStore<T> }];
export default usePersistedState;
