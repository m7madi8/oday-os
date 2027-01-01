/** @typedef {'windows' | 'android' | 'ios' | 'web'} PlatformId */

export const PLATFORM_IDS = /** @type {const} */ (['windows', 'android', 'ios', 'web']);

/**
 * @param {Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> | null} [nav]
 */
export function isAppleTouchDevice(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return false;
  const ua = nav.userAgent || '';
  const platform = nav.platform || '';
  if (/iPhone|iPod|iPad/i.test(ua)) return true;
  if (/Macintosh|Mac OS X/i.test(ua) && Number(nav.maxTouchPoints || 0) > 1) return true;
  if (platform === 'MacIntel' && Number(nav.maxTouchPoints || 0) > 1) return true;
  return false;
}

/**
 * @param {Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> | null} [nav]
 * @returns {PlatformId}
 */
export function detectVisitorPlatform(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return 'web';
  const ua = nav.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (isAppleTouchDevice(nav)) return 'ios';
  if (/Windows/i.test(ua)) return 'windows';
  return 'web';
}

/**
 * @param {PlatformId} detected
 * @returns {PlatformId[]}
 */
export function orderedPlatforms(detected) {
  const ids = [...PLATFORM_IDS];
  if (!ids.includes(detected)) return ids;
  return [detected, ...ids.filter((id) => id !== detected)];
}
