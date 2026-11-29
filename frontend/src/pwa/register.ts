/**
 * Register the production service worker after the first page load.
 *
 * Updates use the browser's default waiting phase: a new worker does not force a
 * reload while photos or videos still live only in memory. Development stays free
 * of service-worker caches so Vite HMR remains deterministic.
 */
export function registerPwa(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  window.addEventListener(
    'load',
    () => {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // The app remains usable online if registration is unavailable.
      })
    },
    { once: true },
  )
}
