/**
 * Centralized API URL builder for web (relative `/api/*`) and Capacitor/APK
 * builds (optional `VITE_API_BASE_URL` pointing at a hosted backend server).
 *
 * Keeping all HTTP endpoint construction here ensures server/proxy code never
 * needs to be imported into the client or Capacitor bundle.
 */

export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL;
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\/+$/, '');
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (!base) return normalizedPath;
  return `${base}${normalizedPath}`;
}
