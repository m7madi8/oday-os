import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { getCanonicalUiUrl } from '@/config/canonicalUrls';
import { appStage } from '@/lib/serverPolicy';
import { isRemoteApkNewer } from '@/lib/androidApkVersionCompare';

export type AndroidReleaseInfo = {
  version: string;
  versionCode: number;
  downloadUrl: string;
  fileName: string;
  sizeBytes?: number;
  sha256?: string;
};

export type ApkUpdateOffer = {
  remote: AndroidReleaseInfo;
  installedVersion: string;
  installedVersionCode: number;
};

function readInstalledVersionCode(): number {
  const fromConfig = Constants.expoConfig?.android?.versionCode;
  if (typeof fromConfig === 'number' && fromConfig > 0) return fromConfig;
  if (Platform.OS === 'android' && Application.nativeBuildVersion) {
    const parsed = parseInt(String(Application.nativeBuildVersion), 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

function installedVersionName(): string {
  return (
    Constants.expoConfig?.version ||
    Application.nativeApplicationVersion ||
    '0.0.0'
  );
}

function parseVersionCodeFromAsset(fileName: string, body?: string): number {
  const nameMatch = fileName.match(/-vc(\d+)(?:-|\.)/i);
  if (nameMatch?.[1]) return parseInt(nameMatch[1], 10);
  if (body) {
    const jsonMatch = body.match(/"versionCode"\s*:\s*(\d+)/);
    if (jsonMatch?.[1]) return parseInt(jsonMatch[1], 10);
  }
  return 0;
}

export async function fetchAndroidReleaseManifest(
  uiOrigin?: string,
): Promise<AndroidReleaseInfo | null> {
  const stage = appStage(process.env.EXPO_PUBLIC_APP_ENV);
  const base = (uiOrigin || getCanonicalUiUrl(stage) || '').replace(/\/$/, '');
  if (!base) return null;

  try {
    const res = await fetch(`${base}/api/releases`, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      platforms?: {
        android?: {
          version?: string;
          fileName?: string;
          downloadUrl?: string;
          sizeBytes?: number;
          versionCode?: number;
          sha256?: string;
        };
      };
    };
    const android = json.platforms?.android;
    if (!android?.downloadUrl || !android.version) return null;
    const fileName = android.fileName || 'ODAY-OS.apk';
    const versionCode =
      typeof android.versionCode === 'number' && android.versionCode > 0
        ? android.versionCode
        : parseVersionCodeFromAsset(fileName);

    return {
      version: android.version,
      versionCode,
      downloadUrl: android.downloadUrl,
      fileName,
      sizeBytes: android.sizeBytes,
      sha256: android.sha256,
    };
  } catch {
    return null;
  }
}

export async function checkForApkUpdate(): Promise<ApkUpdateOffer | null> {
  if (Platform.OS !== 'android' || __DEV__) return null;

  const remote = await fetchAndroidReleaseManifest();
  if (!remote) return null;

  const localCode = readInstalledVersionCode();
  const localVersion = installedVersionName();

  if (!isRemoteApkNewer(localCode, remote.versionCode, localVersion, remote.version)) {
    return null;
  }

  return {
    remote,
    installedVersion: localVersion,
    installedVersionCode: localCode,
  };
}