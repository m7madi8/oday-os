import { app, dialog, ipcMain } from 'electron';
import { assertIpcTrusted } from '../trustedOrigins';
import path from 'node:path';
import { ManagedBackupFiles } from './managedBackupFiles';

let manager: ManagedBackupFiles | undefined;
export function nativeBackupFiles() {
  return manager ??= new ManagedBackupFiles(path.join(app.getPath('userData'), 'oday-backup-files.json'));
}

export function registerBackupIpc() {
  ipcMain.handle('oday:backup:pick-folder', async (event) => {
    assertIpcTrusted(event);
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || !result.filePaths[0]) return null;
    const folder = await nativeBackupFiles().approve(result.filePaths[0]);
    return { path: folder, label: path.basename(folder) };
  });

  ipcMain.handle('oday:backup:test-folder', async (event, folder: string) => {
    assertIpcTrusted(event);
    return { ok: true, path: await nativeBackupFiles().test(folder) };
  });
  ipcMain.handle('oday:backup:write-file', async (event, payload: { folder: string; name: string; data: string; checksum: string }) => {
    assertIpcTrusted(event);
    return nativeBackupFiles().write(payload.folder, payload.name, Buffer.from(payload.data, 'base64'), payload.checksum);
  });
  ipcMain.handle('oday:backup:list-files', async (event, folder: string) => {
    assertIpcTrusted(event);
    return nativeBackupFiles().list(folder);
  });
  ipcMain.handle('oday:backup:delete-file', async (event, payload: { folder: string; name: string }) => {
    assertIpcTrusted(event);
    return nativeBackupFiles().remove(payload.folder, payload.name);
  });
}
