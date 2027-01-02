import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchOfficeSettings } from './api/office';
import { loadOfficeSettings, getOfficeSettingsUpdatedAt } from './officeSettings';

vi.mock('./api/office', () => ({
  fetchOfficeSettings: vi.fn(),
  saveOfficeSettingsApi: vi.fn(),
}));
vi.mock('./auth/session', () => ({
  getToken: async () => 'synthetic-qa',
  isLocalToken: () => false,
}));

describe('office settings confirmed server version', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not accept an old delayed read while a user is editing', async () => {
    fetchOfficeSettings.mockResolvedValueOnce({ settings: {}, updated_at: 12 });
    await loadOfficeSettings({ strict: true });
    let resolve;
    fetchOfficeSettings.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    let editing = false;
    const pending = loadOfficeSettings({ strict: true, accept: () => !editing });
    await Promise.resolve();
    editing = true;
    resolve({ settings: {}, updated_at: 13 });
    expect(await pending).toBeNull();
    expect(getOfficeSettingsUpdatedAt()).toBe(12);
  });

  it('rejects an initial server failure rather than initializing autosave from defaults', async () => {
    fetchOfficeSettings.mockRejectedValueOnce(new Error('offline'));
    await expect(loadOfficeSettings({ strict: true })).rejects.toThrow('offline');
  });
});
