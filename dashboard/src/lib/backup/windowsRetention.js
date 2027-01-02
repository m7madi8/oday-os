const BACKUP_NAME = /^ODAY-Backup_\d{4}_.+\.zip\.enc$/;

export function isManagedBackupFile(name) {
  return BACKUP_NAME.test(String(name || ''));
}

/**
 * @param {Array<{ file_name: string, retention_tier?: string, type?: string, started_at?: string, local_status?: string }>} runs
 * @param {{ retention_intraday_hours?: number, retention_daily_count?: number, retention_monthly_count?: number }} settings
 * @param {string[]} localFiles
 */
export function filesSafeToDelete(runs, settings, localFiles) {
  const keep = new Set();
  const known = new Set((runs || []).filter((run) => run.local_status === 'success').map((run) => run.file_name));
  const hours = Math.max(24, Number(settings?.retention_intraday_hours) || 48);
  const dailyKeep = Math.max(1, Number(settings?.retention_daily_count) || 30);
  const monthlyKeep = Math.max(1, Number(settings?.retention_monthly_count) || 12);
  const cutoff = Date.now() - hours * 3600_000;
  const ordered = [...(runs || [])].sort((a, b) => String(b.started_at || '').localeCompare(String(a.started_at || '')));

  ordered.forEach((run, index) => {
    if (!isManagedBackupFile(run.file_name)) return;
    if (index === 0 || run.local_status === 'pending_sync') keep.add(run.file_name);
    const tier = run.retention_tier || run.type;
    if ((tier === 'intraday' || tier === 'auto') && run.started_at && Date.parse(run.started_at) >= cutoff) {
      keep.add(run.file_name);
    }
  });

  ordered
    .filter((run) => (run.retention_tier || run.type) === 'daily')
    .slice(0, dailyKeep)
    .forEach((run) => keep.add(run.file_name));
  ordered
    .filter((run) => (run.retention_tier || run.type) === 'monthly')
    .slice(0, monthlyKeep)
    .forEach((run) => keep.add(run.file_name));

  return (localFiles || []).filter((name) => isManagedBackupFile(name) && known.has(name) && !keep.has(name));
}
