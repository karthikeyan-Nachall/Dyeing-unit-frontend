/** Base URL for the standalone smart_charts service (no trailing slash). */
export const SMART_CHARTS_BASE_URL =
  (import.meta.env.VITE_SMART_CHARTS_URL as string | undefined)?.replace(/\/$/, '') ?? '';

/** Optional API key when the smart_charts instance requires it. */
export const SMART_CHARTS_API_KEY = (import.meta.env.VITE_SMART_CHARTS_API_KEY as string | undefined) ?? '';
