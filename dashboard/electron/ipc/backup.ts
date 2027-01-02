import { dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { assertIpcTrusted } from '../trustedOrigins';
import { createHash } from 'node:crypto';
import { access, constants, lstat, mkdir, readdir, rename, statfs, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

function normalizePath(input: string) {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;
  const resolved = path.resolve(trimmed);
  if (resolved.includes('..')) return null;
  return resolved;
}

async function validateWritable(folder: string, minBytes = 50_000_000) {
  await mkdir(folder, { recursive: true });
  await access(folder, constants.W_OK);
  try {
    const stats = await statfs(folder);
    if (stats.bavail * stats.bsize < minBytes) {
      throw new Error('مساحة غير كافية');
    }
  } catch {
    /* statfs not on all platforms */
  }
}

function guard(event: IpcMainInvokeEvent) {
  assertIpcTrusted(event);
}

export function registerBackupIpc() {
  ipcMain.handle('oday:backup:pick-folder', async (event) => {
    guard(event);
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || !result.filePaths[0]) return null;
    const folder = normalizePath(result.filePaths[0]);
    if (!folder) throw new Error('مسار غير صالح');
    await validateWritable(folder);
    return { path: folder, label: path.basename(folder) };
  });

  ipcMain.handle('oday:backup:test-folder', async (event, folderPath: string) => {
    guard(event);
    const folder = normalizePath(folderPath);
    if (!folder) throw new Error('مسار غير صالح');
    await validateWritable(folder);
    return { ok: true, path: folder };
  });

  ipcMain.handle(
    'oday:backup:write-file',
    async (event, payload: { folder: string; name: string; data: string; checksum?: string }) => {
      guard(event);
      const folder = normalizePath(payload.folder);
      if (!folder || !payload.name) throw new Error('invalid_payload');
      await validateWritable(folder);
      const target = path.join(folder, path.basename(payload.name));
      const part = `${target}.part`;
      const body = Buffer.from(payload.data, 'base64');
      await writeFile(part, body);
      const digest = createHash('sha256').update(body).digest('hex');
      if (payload.checksum && payload.checksum !== digest) {
        await unlink(part).catch(() => undefined);
        throw new Error('checksum_mismatch');
      }
      await rename(part, target);
      return { ok: true, path: target, checksum_sha256: digest };
    },
  );

  ipcMain.handle('oday:backup:list-files', async (event, folderPath: string) => {
    guard(event);
    const folder = normalizePath(folderPath);
    if (!folder) throw new Error('مسار غير صالح');
    const names = await readdir(folder);
    return names.filter((name) => /^ODAY-Backup_\d{4}_.+\.zip\.enc$/.test(name));
  });

  ipcMain.handle(
    'oday:backup:delete-file',
    async (event, payload: { folder: string; name: string }) => {
      guard(event);
      const folder = normalizePath(payload.folder);
      const name = path.basename(String(payload.name || ''));
      if (!folder || !/^ODAY-Backup_\d{4}_.+\.zip\.enc$/.test(name)) {
        throw new Error('ملف غير مصرح بحذفه');
      }
      const target = path.join(folder, name);
      const stat = await lstat(target);
      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new Error('مسار غير آمن');
      }
      await unlink(target);
      return { ok: true };
    },
  );
}
