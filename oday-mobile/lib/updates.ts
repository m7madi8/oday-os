import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';

export type OtaSyncResult = {
  fetched: boolean;
  pendingReload: boolean;
};

const FOREGROUND_RECHECK_MS = 6 * 60 * 60 * 1000;

/**
 * Native shell updates only (Expo Updates). Vercel UI refreshes via WebView + ui-deploy.json.
 */
export async function syncOtaUpdate(): Promise<OtaSyncResult> {
  if (__DEV__ || Platform.OS === 'web') {
    return { fetched: false, pendingReload: false };
  }
  if (!Updates.isEnabled) {
    return { fetched: false, pendingReload: false };
  }

  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      return { fetched: false, pendingReload: false };
    }
    await Updates.fetchUpdateAsync();
    return { fetched: true, pendingReload: true };
  } catch {
    return { fetched: false, pendingReload: false };
  }
}

export async function applyPendingOtaUpdate(): Promise<void> {
  if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) {
    return;
  }
  try {
    await Updates.reloadAsync();
  } catch {
    // ignore
  }
}

export type ListenForOtaUpdatesOptions = {
  autoReload?: boolean;
};

export function listenForOtaUpdates(options: ListenForOtaUpdatesOptions = {}) {
  const { autoReload = false } = options;

  const handleResult = (result: OtaSyncResult) => {
    if (!result.pendingReload || !autoReload) return;
    void applyPendingOtaUpdate();
  };

  void syncOtaUpdate().then(handleResult);

  const sub = AppState.addEventListener('change', (state) => {
    if (state !== 'active') return;
    void syncOtaUpdate().then(handleResult);
  });

  const interval = setInterval(() => {
    if (AppState.currentState !== 'active') return;
    void syncOtaUpdate().then(handleResult);
  }, FOREGROUND_RECHECK_MS);

  return () => {
    sub.remove();
    clearInterval(interval);
  };
}