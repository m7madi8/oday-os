import { beforeEach, describe, expect, it } from 'vitest';
import { isStandaloneDisplay, shouldRegisterServiceWorker } from '../displayMode';

describe('PWA display mode', () => {
  beforeEach(() => {
    delete window.oday;
    window.matchMedia = (query) => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    });
  });

  it('does not register a service worker inside Electron or the native shell', () => {
    expect(
      shouldRegisterServiceWorker({
        isDev: false,
        windowObj: {
          navigator: { userAgent: 'Mozilla/5.0 Electron/33.0.0', serviceWorker: {} },
        },
      }),
    ).toBe(false);

    expect(
      shouldRegisterServiceWorker({
        isDev: false,
        windowObj: {
          navigator: { userAgent: 'Mozilla/5.0 ODAYOSShell Safari/537.36', serviceWorker: {} },
        },
      }),
    ).toBe(false);
  });

  it('registers in production Safari-like browsers', () => {
    expect(
      shouldRegisterServiceWorker({
        isDev: false,
        windowObj: {
          navigator: {
            userAgent:
              'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Version/17.2 Mobile/15E148 Safari/604.1',
            serviceWorker: {},
          },
        },
      }),
    ).toBe(true);
  });

  it('treats iOS standalone as an installed web app', () => {
    window.navigator.standalone = true;
    expect(isStandaloneDisplay(window)).toBe(true);
  });
});
