import { blobToBase64 } from '../api/client';
import { downloadBackupRun, markBackupLocalSynced } from '../api/backup';
import { filesSafeToDelete } from './windowsRetention';

export async function syncDesktopLocalBackups(runs, folderPath, settings = {}) {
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

  if (window.oday?.backup?.listFiles && window.oday?.backup?.deleteFile) {
    const localFiles = await window.oday.backup.listFiles(folderPath);
    const removable = filesSafeToDelete(runs, settings, localFiles);
    const verified = (runs || []).some((run) => run.local_status === 'success' || run.local_status === 'pending_sync');
    if (verified) {
      for (const name of removable) {
        await window.oday.backup.deleteFile({ folder: folderPath, name });
      }
    }
  }

  return { synced, skipped: runs.length - synced };
}