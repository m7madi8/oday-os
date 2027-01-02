import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, constants, link, lstat, mkdir, open, readFile, realpath, rename, statfs, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BACKUP_NAME = /^ODAY-Backup_\d{4,}_\d{4}-\d{2}-\d{2}_\d{6}_(auto|manual)\.zip\.enc$/;
const SHA256 = /^[a-f0-9]{64}$/;
type RecordEntry = { checksum: string; size: number };
type State = { folder: string; files: Record<string, RecordEntry> };

async function fileDigest(file: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** A native, device-local capability. Only the folder picker can grant it. */
export class ManagedBackupFiles {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private readonly statePath: string) {}

  private serial<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async state(): Promise<State | null> {
    try {
      const value = JSON.parse(await readFile(this.statePath, 'utf8')) as State;
      return typeof value.folder === 'string' && value.files && typeof value.files === 'object' ? value : null;
    } catch {
      return null;
    }
  }

  private async persist(state: State) {
    await mkdir(path.dirname(this.statePath), { recursive: true });
    const tmp = this.statePath + '.' + randomUUID() + '.part';
    try {
      await writeFile(tmp, JSON.stringify(state), { flag: 'wx', mode: 0o600 });
      await rename(tmp, this.statePath);
    } finally {
      await unlink(tmp).catch(() => undefined);
    }
  }

  private async directory(input: string) {
    if (!path.isAbsolute(input)) throw new Error('مسار النسخ غير صالح');
    const actual = await realpath(input);
    if (actual === path.parse(actual).root || !(await lstat(actual)).isDirectory()) throw new Error('اختر مجلداً مخصصاً للنسخ');
    await access(actual, constants.W_OK);
    return actual;
  }

  approve(folder: string) {
    return this.serial(async () => {
      const actual = await this.directory(folder);
      const previous = await this.state();
      await this.persist({ folder: actual, files: previous?.folder === actual ? previous.files : {} });
      return actual;
    });
  }

  private async approved(input: string): Promise<State> {
    const state = await this.state();
    // Compare the filesystem's canonical identity, not the caller's lexical
    // spelling: Windows realpath normalizes drive-letter and directory casing.
    // All file operations still use state.folder, never the supplied alias.
    if (!state || (await this.directory(input)) !== state.folder) {
      throw new Error('اختر مجلد النسخ الاحتياطي من هذا الكمبيوتر أولاً');
    }
    return state;
  }

  test(folder: string) {
    return this.serial(async () => (await this.approved(folder)).folder);
  }

  private async verified(state: State, name: string, verifyHash = true) {
    const entry = state.files[name];
    if (!BACKUP_NAME.test(name) || !entry || !SHA256.test(entry.checksum)) return false;
    const file = path.join(state.folder, name);
    const info = await lstat(file).catch(() => null);
    return !!info && info.isFile() && !info.isSymbolicLink() && info.size === entry.size
      && (!verifyHash || await fileDigest(file).catch(() => '') === entry.checksum);
  }

  write(folder: string, name: string, body: Buffer, checksum: string) {
    return this.serial(async () => {
      const state = await this.approved(folder);
      if (!BACKUP_NAME.test(name) || !SHA256.test(checksum) || body.length === 0) throw new Error('ملف النسخ الاحتياطي غير صالح');
      if (createHash('sha256').update(body).digest('hex') !== checksum) throw new Error('فشل تحقق سلامة النسخة');
      const target = path.join(state.folder, name);
      const existing = await lstat(target).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      });
      if (existing) {
        if (!existing.isFile() || existing.isSymbolicLink() || existing.size !== body.length || await fileDigest(target) !== checksum) {
          throw new Error('ملف موجود مختلف؛ لن يتم استبداله');
        }
      } else {
        // Disk-full must fail, not be swallowed with an unsupported statfs call.
        const stats = await statfs(state.folder).catch(() => null);
        if (stats && stats.bavail * stats.bsize < body.length) throw new Error('مساحة غير كافية');
        const tmp = path.join(state.folder, '.' + name + '.' + randomUUID() + '.part');
        try {
          const handle = await open(tmp, 'wx', 0o600);
          try { await handle.writeFile(body); await handle.sync(); } finally { await handle.close(); }
          // An atomic, exclusive installation. Never overwrite an unrelated file.
          await link(tmp, target);
        } finally {
          await unlink(tmp).catch(() => undefined);
        }
      }
      state.files[name] = { checksum, size: body.length };
      await this.persist(state);
      return { ok: true, path: target, checksum_sha256: checksum };
    });
  }

  list(folder: string) {
    return this.serial(async () => {
      const state = await this.approved(folder);
      const names: string[] = [];
      for (const name of Object.keys(state.files)) {
        if (await this.verified(state, name, false)) names.push(name);
      }
      return names;
    });
  }

  remove(folder: string, name: string) {
    return this.serial(async () => {
      const state = await this.approved(folder);
      if (!await this.verified(state, name)) throw new Error('ملف غير مصرح بحذفه أو تغير محتواه');
      let another = false;
      for (const candidate of Object.keys(state.files)) {
        if (candidate !== name && await this.verified(state, candidate)) { another = true; break; }
      }
      if (!another) throw new Error('لن يتم حذف آخر نسخة سليمة');
      await unlink(path.join(state.folder, name));
      delete state.files[name];
      await this.persist(state);
      return { ok: true };
    });
  }
}
