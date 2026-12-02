import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, ApiError } from '../client';

vi.mock('../../env', () => ({
  getApiRoot: vi.fn(() => ''),
  apiConfigurationError: () => 'لم يُضبط عنوان الخادم.',
}));

vi.mock('../../desktop', () => ({
  isDesktop: () => false,
  getDesktop: () => null,
}));

vi.mock('../../auth/session', () => ({
  getToken: vi.fn().mockResolvedValue(null),
  clearSession: vi.fn(),
}));

describe('api client root configuration', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects requests when API root is not configured', async () => {
    await expect(api('/api/v1/clients')).rejects.toBeInstanceOf(ApiError);
    await expect(api('/api/v1/clients')).rejects.toMatchObject({
      status: 0,
      message: 'لم يُضبط عنوان الخادم.',
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});