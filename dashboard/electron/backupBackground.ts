import { net } from 'electron';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { readStoredKey } from './ipc/store';

const POLL_MS = 5 * 60_000;

async function atomicWrite(folder: string, name: string, bytes: Buffer, checksum?: string) {
  const target = path.join(folder, path.basename(name));
  const part = `${target}.part`;
  await mkdir(folder, { recursive: true });
  await writeFile(part, bytes);
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (checksum && checksum !== digest) {
    await unlink(part).catch(() => undefined);
    throw new Error('checksum_mismatch');
  }
  await rename(part, target);
}

function stripApiRoot(value: string | null) {
  if (!value) return '';
  return value.replace(/\/+$/, '');
}

export function startBackupBackgroundSync() {
  const run = async () => {
    if (!net.isOnline()) return;
    const token = readStoredKey('token');
    const apiRoot = stripApiRoot(readStoredKey('serverUrl'));
    if (!token || !apiRoot) return;

    try {
      const runsRes = await fetch(`${apiRoot}/api/backup/runs`, {
        headers: { 'X-API-TOKEN': token, Accept: 'application/json' },
      });
      if (!runsRes.ok) return;
      const { runs = [] } = await runsRes.json();
      const settingsRes = await fetch(`${apiRoot}/api/backup/settings`, {
        headers: { 'X-API-TOKEN': token, Accept: 'application/json' },
      });
      if (!settingsRes.ok) return;
      const settingsPayload = await settingsRes.json();
      const folder = settingsPayload?.settings?.local_folder_path;
      const mode = settingsPayload?.settings?.local_mode;
      if (!folder || mode !== 'desktop') return;

      for (const run of runs) {
        if (run.local_status !== 'pending_sync' || !run.checksum_sha256) continue;
        const fileRes = await fetch(`${apiRoot}/api/backup/runs/${run.id}/download`, {
          headers: { 'X-API-TOKEN': token },
        });
        if (!fileRes.ok) continue;
        const bytes = Buffer.from(await fileRes.arrayBuffer());
        await atomicWrite(folder, run.file_name, bytes, run.checksum_sha256);
        await fetch(`${apiRoot}/api/backup/runs/${run.id}/local-synced`, {
          method: 'POST',
          headers: {
            'X-API-TOKEN': token,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ checksum: run.checksum_sha256 }),
        }).catch(() => undefined);
      }

      const known = new Set(runs.map((item: { file_name: string }) => item.file_name));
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
      const names = await readdir(folder).catch(() => []);
      for (const name of names) {
        if (!/^ODAY-Backup_\d{4}_.+\.zip\.enc$/.test(name) || keep.has(name) || !known.has(name)) continue;
        const target = path.join(folder, name);
        const stat = await lstat(target).catch(() => null);
        if (!stat || stat.isSymbolicLink() || !stat.isFile()) continue;
        await unlink(target).catch(() => undefined);
      }
    } catch {
      /* background */
    }
  };

  void run();
  return setInterval(() => void run(), POLL_MS);
}