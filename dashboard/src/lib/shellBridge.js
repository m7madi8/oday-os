let dirtyCount = 0;

/** Mark forms / editors that must not be interrupted by a UI reload. */
export function registerDirtySession() {
  dirtyCount += 1;
  return () => {
    dirtyCount = Math.max(0, dirtyCount - 1);
  };
}

export function isSessionDirty() {
  return dirtyCount > 0;
}

/** @returns {'now' | 'defer'} */
export async function getUiReloadConsent() {
  if (dirtyCount > 0) return 'defer';
  return 'now';
}

export function initShellBridge() {
  if (typeof window === 'undefined') return;
  window.__ODAY_SHELL__ = {
    registerDirtySession,
    isSessionDirty,
    getUiReloadConsent,
  };
}