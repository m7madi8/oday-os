declare const __ODAY_UI_BUILD_ID__: string;

interface Window {
  __ODAY_SHELL__?: {
    registerDirtySession: () => () => void;
    isSessionDirty: () => boolean;
    getUiReloadConsent: () => Promise<'now' | 'defer'>;
  };
}