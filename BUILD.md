# Build record: use-persisted-state

Lane E, dependencies resume 2026-12-10, catalog section C
(rust-crypto-js-catalog-2026-12-06.md). Authority: Rene 2026-12-06, resumed 2026-12-10.

- Shape: ESM JavaScript + hand-written .d.ts, zero runtime dependencies,
  React >=18 as optional peer only. No tsc and no React were available on
  the VM, and no heavy install was done to fake either.
- Tests: node --test (Node v24.22.1), 18/18 passing. Covered: core with injected storage/event target: envelope, migration (incl. legacy v0, throwing migrate, unmigrated), corrupt, future-version refusal, cross-tab events, quota/privacy failures, SSR server snapshot.
- NOT tested: React hook render (no React on VM); hook syntax-checked, thin useSyncExternalStore binding.
- Dedupe before build: fleet NAMES.json absent, npm @reneturcios/use-persisted-state E404,
  GitHub CloudCorpRecords/use-persisted-state HTTP 404, not on the hold list.
- Publish record: see lane-e/LEDGER.md in the program hidden_files.
