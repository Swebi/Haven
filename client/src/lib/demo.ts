/** The landing offers "view demo" unless a build sets this to the string "false". */
export const demoEnabled =
  import.meta.env.VITE_STATIC_DEMO === 'true' || import.meta.env.VITE_DEMO_ENABLED !== 'false';

/**
 * A build with `VITE_STATIC_DEMO=true` has no API: `lib/api.ts` answers every request from the
 * in-browser demo (`src/demo`), which holds the same fictional ledger the shared demo user has.
 * Accounts, Gmail and real sync do not exist in such a build.
 */
export const staticDemo = import.meta.env.VITE_STATIC_DEMO === 'true';
