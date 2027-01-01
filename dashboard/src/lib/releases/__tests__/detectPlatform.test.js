import { describe, expect, it } from 'vitest';
import { detectVisitorPlatform, isAppleTouchDevice, orderedPlatforms } from '../detectPlatform';

function nav(userAgent, extra = {}) {
  return { userAgent, platform: extra.platform || '', maxTouchPoints: extra.maxTouchPoints || 0 };
}

describe('detectVisitorPlatform', () => {
  it('keeps Windows installer recommendation on desktop Chrome', () => {
    const windows = nav(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      { platform: 'Win32' },
    );
    expect(detectVisitorPlatform(windows)).toBe('windows');
    expect(orderedPlatforms('windows')[0]).toBe('windows');
  });

  it('keeps Android APK recommendation on Pixel Chrome', () => {
    const android = nav(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      { platform: 'Linux armv8l' },
    );
    expect(detectVisitorPlatform(android)).toBe('android');
    expect(isAppleTouchDevice(android)).toBe(false);
    expect(orderedPlatforms('android')[0]).toBe('android');
  });

  it('detects iPhone Safari as the iOS PWA option', () => {
    const iphone = nav(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
      { platform: 'iPhone', maxTouchPoints: 5 },
    );
    expect(detectVisitorPlatform(iphone)).toBe('ios');
    expect(orderedPlatforms('ios')).toEqual(['ios', 'windows', 'android', 'web']);
  });

  it('detects iPadOS desktop UA as Apple touch, not Mac web', () => {
    const ipad = nav(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
      { platform: 'MacIntel', maxTouchPoints: 5 },
    );
    expect(isAppleTouchDevice(ipad)).toBe(true);
    expect(detectVisitorPlatform(ipad)).toBe('ios');
  });

  it('treats a non-touch Mac as web, not iOS', () => {
    const mac = nav(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
      { platform: 'MacIntel', maxTouchPoints: 0 },
    );
    expect(detectVisitorPlatform(mac)).toBe('web');
  });
});
