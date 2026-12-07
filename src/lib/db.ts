/* Record access. Which implementation is bundled depends on the build mode:
   - default      → server API (real accounts)
   - VITE_STATIC  → IndexedDB (offline, accounts live in this browser) */

export * from './types';
export * from '@mode/storage';
