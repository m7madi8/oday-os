import { blobToBase64 } from '../api/client';
import { downloadBackupRun, markBackupLocalSynced } from '../api/backup';

export async function syncDesktopLocalBackups(runs, folderPath) {
  if (!folderPath || !window.oday?.backup?.writeFile) {
    return { synced: 0, skipped: runs.length };
  }

  let synced = 0;
  for (const run of runs) {
    if (run.local_status !== 'pending_sync' || !run.checksum_sha256) continue;
    if (!run.id) continue;
    const blob = await downloadBackupRun(run.id);
    const data = await blobToBase64(blob);
    await window.oday.backup.writeFile({
      folder: folderPath,
      name: run.file_name,
      data,
      checksum: run.checksum_sha256,
    });
    await markBackupLocalSynced(run.id, run.checksum_sha256);
    synced += 1;
  }

  return { synced, skipped: runs.length - synced };
}