# @reneturcios/use-persisted-state

`useState` persisted to localStorage, with the parts naive versions skip:
a versioned envelope so schema changes migrate instead of corrupting,
cross-tab sync over storage events, SSR-safe init with no hydration
mismatch, and honest statuses instead of silent data loss. Zero runtime
dependencies; React is an optional peer, and the core store works without
any framework.

## Install

```sh
npm install @reneturcios/use-persisted-state
```

## React

```jsx
import { usePersistedState } from "@reneturcios/use-persisted-state/react";

function Settings() {
  const [prefs, setPrefs, { status, reset }] = usePersistedState(
    "prefs",
    { theme: "dark", density: "cozy" },
    {
      version: 2,
      migrate: (old, fromVersion) =>
        fromVersion < 2 ? { theme: old.theme ?? "dark", density: "cozy" } : old,
    },
  );
  return (
    <button onClick={() => setPrefs((p) => ({ ...p, theme: "light" }))}>
      {prefs.theme} ({status})
    </button>
  );
}
```

Open the page in a second tab and change it there: this tab updates, because
the store listens for `storage` events. Garbage written by another tab is
ignored rather than adopted.

## What the statuses mean

`ok`, `missing`, `migrated`, `unmigrated` (older data, no migrate given),
`migration-error` (your migrate threw; see `lastError`), `corrupt`,
`future`, and `memory-only` (no localStorage: SSR or blocked storage).

Two data-loss guards worth knowing:

- Data stored by a **newer** version of your app is never silently
  overwritten by an older build. `set` throws until you pass
  `{ force: true }`. This is the rolled-back-deploy case that eats user data.
- Corrupt, unmigrated, and future data are left exactly as found on load.
  Only an explicit `set` replaces them. A successful migration is written
  back immediately, so it runs once, not on every load.

Legacy bare JSON already sitting under your key (no envelope) is treated as
version 0 and passed to `migrate`, so adopting this package over an existing
`JSON.parse(localStorage.getItem(...))` is one migration function. A quota
error on write keeps the in-memory value and records `lastError`.

SSR: the server snapshot is always the initial value, so hydration matches
the server HTML and React then re-renders with the stored value. Expect one
post-hydration update when a stored value exists; that is the correct trade
against a hydration mismatch.

## Without React

```js
import { createPersistedStore, decodeEnvelope, encodeEnvelope }
  from "@reneturcios/use-persisted-state";

const store = createPersistedStore({ key: "draft", initial: "", version: 1 });
store.subscribe(() => console.log(store.getState()));
store.set("hello");
```

Storage and the event target are injectable (`storage`, `eventTarget`),
which is also how the test suite drives every case in plain Node.

## Testing note

The core is covered by `node --test`: envelope round-trips, migrations,
legacy data, corrupt and future data, quota and privacy-mode failures,
cross-tab events, snapshot identity. The React hook is a small
`useSyncExternalStore` binding, syntax-checked but not render-tested in
this package's own suite.

MIT, Rene Turcios.
