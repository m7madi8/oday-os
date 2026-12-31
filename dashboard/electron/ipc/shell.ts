import { ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import { isShellOpenUrlAllowed } from '../security';
import { assertIpcTrusted } from '../trustedOrigins';

export function registerShellIpc() {
  ipcMain.handle('oday:shell:open', async (event, url: string) => {
    assertIpcTrusted(event);
    if (typeof url !== 'string' || !isShellOpenUrlAllowed(url)) return false;
    await shell.openExternal(url);
    return true;
  });
}
