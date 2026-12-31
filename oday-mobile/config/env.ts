import { PRODUCTION_API_URL } from '@/config/canonicalUrls';
import { appStage } from '@/lib/serverPolicy';
import { getApiUrl } from '@/lib/server';

export const ENV = {
  get apiUrl() {
    const url = getApiUrl();
    if (url) return url;
    if (appStage(process.env.EXPO_PUBLIC_APP_ENV) === 'production') {
      return PRODUCTION_API_URL;
    }
    return '';
  },
  appEnv: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
} as const;
