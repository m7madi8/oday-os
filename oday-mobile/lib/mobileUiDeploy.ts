import * as Updates from 'expo-updates';

const POLL_MS = 5 * 60 * 1000;

export async function fetchRemoteUiBuildId(uiOrigin: string) {
  const base = uiOrigin.replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/ui-deploy.json?ts=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as { buildId?: string };
    return typeof json.buildId === 'string' ? json.buildId : null;
  } catch {
    return null;
  }
}

/** Shell-only: Expo OTA updates native wrapper, not Vercel UI. */
export function shellUpdatesEnabled() {
  return Updates.isEnabled && !__DEV__;
}

export function listenForShellUiRefresh(
  uiOrigin: string,
  reload: () => void,
) {
  if (!uiOrigin || __DEV__) return () => {};

  let lastId: string | null = null;
  let stopped = false;

  const tick = async () => {
    if (stopped) return;
    const buildId = await fetchRemoteUiBuildId(uiOrigin);
    if (!buildId) return;
    if (lastId && buildId !== lastId) {
      reload();
    }
    lastId = buildId;
  };

  const interval = setInterval(() => void tick(), POLL_MS);
  void tick();
  return () => {
    stopped = true;
    clearInterval(interval);
  };
}