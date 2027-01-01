import { getUiReloadConsent } from './shellBridge';

const POLL_MS = 5 * 60 * 1000;
const LOCAL_BUILD_ID = typeof __ODAY_UI_BUILD_ID__ !== 'undefined' ? __ODAY_UI_BUILD_ID__ : 'dev';

function manifestUrl() {
  const base = String(import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  return `${base}ui-deploy.json?ts=${Date.now()}`;
}

export async function fetchRemoteUiBuildId() {
  try {
    const response = await fetch(manifestUrl(), { cache: 'no-store' });
    if (!response.ok) return null;
    const json = await response.json();
    return typeof json?.buildId === 'string' ? json.buildId : null;
  } catch {
    return null;
  }
}

export async function tryApplyUiRefresh({ reload } = {}) {
  const remoteId = await fetchRemoteUiBuildId();
  if (!remoteId || remoteId === LOCAL_BUILD_ID) return { refreshed: false };

  const consent = await getUiReloadConsent();
  if (consent !== 'now') return { refreshed: false, deferred: true, buildId: remoteId };

  if (reload) {
    await reload();
    return { refreshed: true, buildId: remoteId };
  }
  window.location.reload();
  return { refreshed: true, buildId: remoteId };
}

export function listenForUiDeployRefresh(onAvailable) {
  let stopped = false;
  let lastSeen = LOCAL_BUILD_ID;

  const tick = async () => {
    if (stopped) return;
    const remoteId = await fetchRemoteUiBuildId();
    if (!remoteId || remoteId === lastSeen || remoteId === LOCAL_BUILD_ID) return;
    lastSeen = remoteId;
    onAvailable?.({ buildId: remoteId });
    const desktop = window.oday?.ui?.reload;
    await tryApplyUiRefresh({
      reload: desktop ? () => window.oday.ui.reload() : undefined,
    });
  };

  const interval = window.setInterval(() => void tick(), POLL_MS);
  const onVisible = () => {
    if (document.visibilityState === 'visible') void tick();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pageshow', onVisible);
  void tick();

  return () => {
    stopped = true;
    window.clearInterval(interval);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pageshow', onVisible);
  };
}