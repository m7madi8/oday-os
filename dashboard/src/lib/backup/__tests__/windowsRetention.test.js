import { describe, expect, it } from 'vitest';
import { filesSafeToDelete, isManagedBackupFile } from '../windowsRetention';

describe('windowsRetention', () => {
  it('never selects unrelated files', () => {
    expect(isManagedBackupFile('notes.txt')).toBe(false);
    expect(isManagedBackupFile('ODAY-Backup_0001_2026-01-01_120000_auto.zip.enc')).toBe(true);
  });

  it('keeps the newest backup and recent recovery points', () => {
    const runs = [
      {
        file_name: 'ODAY-Backup_0002_2027-01-02_120000_daily.zip.enc',
        retention_tier: 'daily',
        local_status: 'success',
        started_at: '2027-01-02T12:00:00Z',
      },
      {
        file_name: 'ODAY-Backup_0001_2026-01-01_120000_auto.zip.enc',
        retention_tier: 'intraday',
        local_status: 'success',
        started_at: '2026-01-01T12:00:00Z',
      },
    ];
    const removable = filesSafeToDelete(
      runs,
      { retention_intraday_hours: 48, retention_daily_count: 30, retention_monthly_count: 12 },
      [
        'notes.txt',
        'ODAY-Backup_9999_2026-01-01_120000_auto.zip.enc',
        'ODAY-Backup_0001_2026-01-01_120000_auto.zip.enc',
        'ODAY-Backup_0002_2027-01-02_120000_daily.zip.enc',
      ],
    );
    expect(removable).toEqual(['ODAY-Backup_0001_2026-01-01_120000_auto.zip.enc']);
  });
});
