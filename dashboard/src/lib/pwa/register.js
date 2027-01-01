import { getUiReloadConsent } from '../shellBridge';
import { shouldRegisterServiceWorker } from './displayMode';

/**
 * Registers the production service worker for browser / iOS PWA only.
 * Native shells and Electron keep their own offline + reload policy.
 */
export function registerPwa() {
  if (!shouldRegisterServiceWorker()) return () => {};

  let cancelled = false;

  const onControllerChange = async () => {
    if (cancelled) return;
    if ((await getUiReloadConsent()) !== 'now') return;
    window.location.reload();
  };

  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((registration) => {
    if (cancelled) return;
    registration.update?.();
    const onVisible = () => {
      if (document.visibilityState === 'visible') registration.update?.();
    };
    document.addEventListener('visibilitychange', onVisible);
    registration._odayOnVisible = onVisible;
  }).catch(() => {
    /* PWA is additive; login still works without the worker. */
  });

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  return () => {
    cancelled = true;
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
  };
}
