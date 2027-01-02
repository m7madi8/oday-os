import { net } from 'electron';
import { readStoredKey } from './ipc/store';
import { nativeBackupFiles } from './ipc/backup';
import { PRODUCTION_API_URL } from './canonical';

const POLL_MS = 5 * 60_000;

function stripApiRoot(value: string | null) {
  if (!value) return '';
  return value.replace(/\/+$/, '');
}

export function startBackupBackgroundSync() {
  let running = false;
  const run = async () => {
    if (running || !net.isOnline()) return;
    const token = readStoredKey('token');
    const apiRoot = stripApiRoot(readStoredKey('serverUrl'));
    if (!token || apiRoot !== PRODUCTION_API_URL) return;

    running = true;
    try {
      const runsRes = await fetch(`${apiRoot}/api/backup/runs`, {
        redirect: 'error',
        signal: AbortSignal.timeout(120_000),
        headers: { 'X-API-TOKEN': token, Accept: 'application/json' },
      });
      if (!runsRes.ok) return;
      const { runs = [] } = await runsRes.json();
      const settingsRes = await fetch(`${apiRoot}/api/backup/settings`, {
        redirect: 'error',
        signal: AbortSignal.timeout(120_000),
        headers: { 'X-API-TOKEN': token, Accept: 'application/json' },
      });
      if (!settingsRes.ok) return;
      const settingsPayload = await settingsRes.json();
      const folder = settingsPayload?.settings?.local_folder_path;
      const mode = settingsPayload?.settings?.local_mode;
      if (!folder || mode !== 'desktop') return;
      await nativeBackupFiles().test(folder);

      for (const run of runs) {
        if (run.local_status !== 'pending_sync' || !run.checksum_sha256) continue;
        const fileRes = await fetch(`${apiRoot}/api/backup/runs/${run.id}/download`, {
          redirect: 'error',
          signal: AbortSignal.timeout(120_000),
          headers: { 'X-API-TOKEN': token },
        });
        if (!fileRes.ok) continue;
        const bytes = Buffer.from(await fileRes.arrayBuffer());
        await nativeBackupFiles().write(folder, run.file_name, bytes, run.checksum_sha256);
        await fetch(`${apiRoot}/api/backup/runs/${run.id}/local-synced`, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(120_000),
          headers: {
            'X-API-TOKEN': token,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ checksum: run.checksum_sha256 }),
        }).catch(() => undefined);
      }

      const known = new Set(runs.filter((item: { local_status: string }) => item.local_status === 'success').map((item: { file_name: string }) => item.file_name));
      const ordered = [...runs].sort((a: { started_at?: string }, b: { started_at?: string }) =>
        String(b.started_at || '').localeCompare(String(a.started_at || '')),
      );
      const hours = Math.max(24, Number(settingsPayload?.settings?.retention_intraday_hours) || 48);
      const dailyKeep = Math.max(1, Number(settingsPayload?.settings?.retention_daily_count) || 30);
      const monthlyKeep = Math.max(1, Number(settingsPayload?.settings?.retention_monthly_count) || 12);
      const cutoff = Date.now() - hours * 3600_000;
      const keep = new Set<string>();
      ordered.forEach((item: { file_name?: string; retention_tier?: string; type?: string; started_at?: string; local_status?: string }, index: number) => {
        if (!item.file_name) return;
        if (index === 0 || item.local_status === 'pending_sync') keep.add(item.file_name);
        const tier = item.retention_tier || item.type;
        if ((tier === 'intraday' || tier === 'auto') && item.started_at && Date.parse(item.started_at) >= cutoff) {
          keep.add(item.file_name);
        }
      });
      ordered
        .filter((item: { retention_tier?: string; type?: string }) => (item.retention_tier || item.type) === 'daily')
        .slice(0, dailyKeep)
        .forEach((item: { file_name?: string }) => {
          if (item.file_name) keep.add(item.file_name);
        });
      ordered
        .filter((item: { retention_tier?: string; type?: string }) => (item.retention_tier || item.type) === 'monthly')
        .slice(0, monthlyKeep)
        .forEach((item: { file_name?: string }) => {
          if (item.file_name) keep.add(item.file_name);
        });
      const names = await nativeBackupFiles().list(folder);
      for (const name of names) {
        if (keep.has(name) || !known.has(name)) continue;
        await nativeBackupFiles().remove(folder, name).catch(() => undefined);
      }
    } catch {
      /* background — retry at the next interval */
    } finally {
      running = false;
    }
  };

  void run();
  return setInterval(() => void run(), POLL_MS);
}