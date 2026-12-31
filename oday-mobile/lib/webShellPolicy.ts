import { Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { appStage } from './serverPolicy';
import { getCanonicalUiUrl } from '@/config/canonicalUrls';
import { allowedNavigationOrigin } from './navigationAllowlist';

export { allowedNavigationOrigin } from './navigationAllowlist';

export function getShellUiUrl() {
  const stage = appStage(process.env.EXPO_PUBLIC_APP_ENV);
  const url = getCanonicalUiUrl(stage);
  if (url) return url;
  if (stage === 'development') {
    const dev = String(process.env.EXPO_PUBLIC_DEV_UI_URL || '').trim();
    if (dev) return dev.replace(/\/$/, '');
  }
  return '';
}

export async function handleExternalUrl(url: string, stage: string) {
  if (allowedNavigationOrigin(url, stage)) return 'allow' as const;
  const canOpen = await Linking.canOpenURL(url);
  if (canOpen) {
    await WebBrowser.openBrowserAsync(url);
  }
  return 'deny' as const;
}