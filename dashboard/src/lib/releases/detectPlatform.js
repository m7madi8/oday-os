/** @typedef {'windows' | 'android' | 'web'} PlatformId */

/**
 * @returns {PlatformId}
 */
export function detectVisitorPlatform() {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows/i.test(ua)) return 'windows';
  return 'web';
}