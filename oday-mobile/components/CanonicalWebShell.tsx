import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import type { WebViewNavigation } from 'react-native-webview/lib/WebViewTypes';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import { getShellUiUrl, allowedNavigationOrigin, handleExternalUrl } from '@/lib/webShellPolicy';
import { appStage } from '@/lib/serverPolicy';
import { listenForShellUiRefresh } from '@/lib/mobileUiDeploy';
import { ApkUpdateBanner } from '@/components/ApkUpdateBanner';
import { C } from '@/theme';

export function CanonicalWebShell() {
  const stage = appStage(process.env.EXPO_PUBLIC_APP_ENV);
  const uiUrl = useMemo(() => getShellUiUrl(), [stage]);
  const webRef = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const reloadWeb = useCallback(() => {
    webRef.current?.reload();
  }, []);

  useEffect(() => {
    if (!uiUrl) return undefined;
    return listenForShellUiRefresh(uiUrl, reloadWeb);
  }, [uiUrl, reloadWeb]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const onNavChange = useCallback((nav: WebViewNavigation) => {
    setCanGoBack(nav.canGoBack);
  }, []);

  const onShouldStart = useCallback(
    (request: { url: string }) => {
      const { url } = request;
      if (!url || url === 'about:blank') return true;
      if (allowedNavigationOrigin(url, stage)) return true;
      void handleExternalUrl(url, stage);
      return false;
    },
    [stage],
  );

  const onFileDownload = useCallback(async ({ nativeEvent }: { nativeEvent: { downloadUrl: string } }) => {
    const { downloadUrl } = nativeEvent;
    if (!downloadUrl.startsWith('https://')) return;
    try {
      const name = decodeURIComponent(downloadUrl.split('/').pop() || 'oday-file');
      const dest = `${FileSystem.cacheDirectory}${name}`;
      const result = await FileSystem.downloadAsync(downloadUrl, dest);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri);
      }
    } catch {
      // user keeps browsing
    }
  }, []);

  if (!uiUrl) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <Text style={styles.errorTitle}>لم يُضبط عنوان الواجهة</Text>
          <Text style={styles.errorBody}>عيّن EXPO_PUBLIC_CANONICAL_UI_URL لبيئة الإنتاج.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ApkUpdateBanner />
      {loadError ? (
        <View style={styles.errorBar}>
          <Text style={styles.errorBody}>تعذر تحميل الواجهة. اسحب للتحديث أو أعد فتح التطبيق.</Text>
        </View>
      ) : null}
      <WebView
        ref={webRef}
        source={{ uri: uiUrl }}
        style={styles.web}
        allowsBackForwardNavigationGestures
        pullToRefreshEnabled={Platform.OS === 'android'}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        setSupportMultipleWindows={false}
        originWhitelist={['https://*']}
        onNavigationStateChange={onNavChange}
        onShouldStartLoadWithRequest={onShouldStart}
        onFileDownload={Platform.OS === 'android' ? onFileDownload : undefined}
        onError={() => setLoadError(true)}
        onHttpError={() => setLoadError(true)}
        onLoad={() => setLoadError(false)}
        startInLoadingState
        renderLoading={() => (
          <View style={styles.center}>
            <ActivityIndicator color={C.ink} size="large" />
          </View>
        )}
        applicationNameForUserAgent="ODAYOSShell"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.sidebar,
  },
  web: {
    flex: 1,
    backgroundColor: C.paper,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.sidebar,
  },
  errorBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#2a1f1f',
  },
  errorTitle: {
    color: '#f5e6e6',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorBody: {
    color: '#d8cccc',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
  },
});