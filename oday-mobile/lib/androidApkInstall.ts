import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import type { AndroidReleaseInfo } from '@/lib/androidApkRelease';

export type ApkDownloadProgress = {
  totalBytes: number;
  downloadedBytes: number;
};

/**
 * Downloads APK to cache and opens the system package installer (user must confirm).
 */
export async function downloadAndPromptInstallApk(
  release: AndroidReleaseInfo,
  onProgress?: (p: ApkDownloadProgress) => void,
): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('apk_install_android_only');
  }
  if (!release.downloadUrl.startsWith('https://')) {
    throw new Error('apk_install_https_only');
  }

  const safeName = release.fileName.replace(/[^\w.\-]+/g, '_');
  const dest = `${FileSystem.cacheDirectory}oday-update-${safeName}`;

  const callback = onProgress
    ? (data: FileSystem.DownloadProgressData) => {
        onProgress({
          totalBytes: data.totalBytesExpectedToWrite,
          downloadedBytes: data.totalBytesWritten,
        });
      }
    : undefined;

  const download = FileSystem.createDownloadResumable(release.downloadUrl, dest, {}, callback);
  const result = await download.downloadAsync();
  if (!result?.uri) {
    throw new Error('apk_download_failed');
  }

  const contentUri = await FileSystem.getContentUriAsync(result.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    flags: 1,
    type: 'application/vnd.android.package-archive',
  });
}