import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ManagedBackupFiles } from './managedBackupFiles';

const first = 'ODAY-Backup_0001_2027-01-01_120000_auto.zip.enc';
const second = 'ODAY-Backup_0002_2027-01-02_120000_auto.zip.enc';
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const body = Buffer.from('synthetic encrypted backup');
let root: string;
let folder: string;
let other: string;
let files: ManagedBackupFiles;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'oday-backup-test-'));
  folder = path.join(root, 'selected');
  other = path.join(root, 'not-selected');
  await mkdir(folder);
  await mkdir(other);
  files = new ManagedBackupFiles(path.join(root, 'state.json'));
});
afterEach(async () => rm(root, { recursive: true, force: true }));

describe('device-local backup capability', () => {
  it('requires an approved local folder and rejects arbitrary paths or files', async () => {
    await expect(files.write(folder, first, body, digest(body))).rejects.toThrow();
    await files.approve(folder);
    await expect(files.write(other, first, body, digest(body))).rejects.toThrow();
    await expect(files.write(folder, '../outside.txt', body, digest(body))).rejects.toThrow();
    await expect(files.write(folder, first, body, '0'.repeat(64))).rejects.toThrow();
    expect(await files.list(folder)).toEqual([]);
  });
  it('accepts alternate spellings only when they resolve to the approved directory', async () => {
    const approvedAlias = path.join(root, 'approved-alias');
    const differentAlias = path.join(root, 'different-alias');
    await symlink(folder, approvedAlias, 'junction');
    await symlink(other, differentAlias, 'junction');
    const canonical = await files.approve(folder);
    expect(await files.test(approvedAlias)).toBe(canonical);
    await files.write(approvedAlias, first, body, digest(body));
    await expect(files.write(differentAlias, second, body, digest(body))).rejects.toThrow();
    expect(await files.list(folder)).toEqual([first]);
    await expect(readFile(path.join(other, second))).rejects.toThrow();
  });
  it('retains the last verified backup, even when another untracked file exists', async () => {
    await files.approve(folder);
    await files.write(folder, first, body, digest(body));
    await writeFile(path.join(folder, second), body);
    await expect(files.remove(folder, first)).rejects.toThrow('آخر نسخة');
    await expect(files.remove(folder, second)).rejects.toThrow();
    expect(await readFile(path.join(folder, first))).toEqual(body);
  });
  it('never overwrites a different file; retries are safe, and verified files can be pruned', async () => {
    await files.approve(folder);
    await writeFile(path.join(folder, first), 'unrelated');
    await expect(files.write(folder, first, body, digest(body))).rejects.toThrow();
    expect(await readFile(path.join(folder, first), 'utf8')).toBe('unrelated');
    await rm(path.join(folder, first));
    await Promise.all([files.write(folder, first, body, digest(body)), files.write(folder, first, body, digest(body))]);
    await files.write(folder, second, body, digest(body));
    await files.remove(folder, first);
    expect(await files.list(folder)).toEqual([second]);
    await expect(files.remove(folder, second)).rejects.toThrow('آخر نسخة');
  });
  it('rejects tampered files from deletion and ignores them as the last good backup', async () => {
    await files.approve(folder);
    await files.write(folder, first, body, digest(body));
    await files.write(folder, second, body, digest(body));
    await writeFile(path.join(folder, second), Buffer.alloc(body.length, 1));
    await expect(files.remove(folder, second)).rejects.toThrow();
    await expect(files.remove(folder, first)).rejects.toThrow('آخر نسخة');
  });
});
