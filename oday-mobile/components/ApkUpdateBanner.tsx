import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { checkForApkUpdate, type ApkUpdateOffer } from '@/lib/androidApkRelease';
import { downloadAndPromptInstallApk } from '@/lib/androidApkInstall';
import { C } from '@/theme';

const RECHECK_MS = 6 * 60 * 60 * 1000;

export function ApkUpdateBanner() {
  const [offer, setOffer] = useState<ApkUpdateOffer | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const next = await checkForApkUpdate();
    setOffer(next);
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), RECHECK_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const onInstall = async () => {
    if (!offer || busy) return;
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      await downloadAndPromptInstallApk(offer.remote, (p) => {
        if (p.totalBytes > 0) {
          setProgress(Math.round((p.downloadedBytes / p.totalBytes) * 100));
        }
      });
      setDismissed(true);
    } catch {
      setError('تعذّر تنزيل التحديث. تحقّق من الاتصال وحاول لاحقاً.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  if (!offer || dismissed) return null;

  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <View style={styles.textCol}>
        <Text style={styles.title}>تحديث ODAY OS متوفر</Text>
        <Text style={styles.body}>
          الإصدار {offer.installedVersion} → {offer.remote.version}
          {offer.remote.versionCode > offer.installedVersionCode
            ? ` (${offer.installedVersionCode} → ${offer.remote.versionCode})`
            : ''}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {busy && progress !== null ? (
          <Text style={styles.body}>جارٍ التنزيل… {progress}%</Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Pressable
          onPress={() => setDismissed(true)}
          style={styles.btnGhost}
          disabled={busy}
          accessibilityLabel="تأجيل التحديث"
        >
          <Text style={styles.btnGhostText}>لاحقاً</Text>
        </Pressable>
        <Pressable
          onPress={() => void onInstall()}
          style={styles.btnPrimary}
          disabled={busy}
          accessibilityLabel="تنزيل وتثبيت التحديث"
        >
          {busy ? (
            <ActivityIndicator color={C.paper} size="small" />
          ) : (
            <Text style={styles.btnPrimaryText}>تحديث</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#1a2332',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  textCol: { flex: 1 },
  title: { color: C.paper, fontSize: 13, fontWeight: '600' },
  body: { color: 'rgba(255,255,255,0.75)', fontSize: 11, marginTop: 2 },
  error: { color: '#f4a5a5', fontSize: 11, marginTop: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnGhost: { paddingHorizontal: 10, paddingVertical: 8 },
  btnGhostText: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  btnPrimary: {
    backgroundColor: C.emerald,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 72,
    alignItems: 'center',
  },
  btnPrimaryText: { color: C.paper, fontSize: 12, fontWeight: '600' },
});