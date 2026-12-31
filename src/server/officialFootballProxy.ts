/**
 * Backward-compatible re-export facade.
 *
 * Canonical server proxy implementation lives in `server/officialFootballProxy.ts`
 * so server-only code stays outside `src/` and is never bundled into client/Capacitor builds.
 */
export { registerOfficialFootballProxyRoutes } from '../../server/officialFootballProxy';
