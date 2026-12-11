export type PersistedStatus = "ok" | "missing" | "corrupt" | "migrated" | "unmigrated" | "migration-error" | "future" | "memory-only";
export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; }
export interface PersistedOptions<T> {
  key: string; initial: T | (() => T); version?: number;
  migrate?: (value: unknown, fromVersion: number, toVersion: number) => T;
  storage?: StorageLike | null;
  eventTarget?: { addEventListener(t: string, fn: (e: any) => void): void; removeEventListener?(t: string, fn: (e: any) => void): void } | null;
  now?: () => number;
}
export interface PersistedState<T> { value: T; status: PersistedStatus; lastError: unknown; key: string; version: number; }
export interface PersistedStore<T> {
  get(): T; set(next: T | ((prev: T) => T), opts?: { force?: boolean }): T; reset(): T;
  getState(): PersistedState<T>; getSnapshot(): PersistedState<T>; getServerSnapshot(): PersistedState<T>;
  handleStorageEvent(event: { key: string | null; newValue?: string | null }): boolean;
  subscribe(fn: () => void): () => void; destroy(): void;
}
export declare function encodeEnvelope(value: unknown, version?: number, savedAt?: number): string;
export declare function decodeEnvelope<T>(raw: string | null | undefined, opts?: { version?: number; migrate?: PersistedOptions<T>["migrate"]; initial?: T | (() => T) }): { value: T; status: PersistedStatus; storedVersion?: number; savedAt?: number; error?: unknown };
export declare function createPersistedStore<T>(options: PersistedOptions<T>): PersistedStore<T>;
export default createPersistedStore;
