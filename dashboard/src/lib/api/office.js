import { api } from './client';

export function fetchOverview() {
  return api('/api/oday/mobile/overview');
}

export function fetchOfficeSettings() {
  return api('/api/oday/mobile/office-settings');
}

export function saveOfficeSettingsApi(settings, expectedUpdatedAt = 0) {
  return api('/api/oday/mobile/office-settings', {
    method: 'PUT',
    body: { settings, expected_updated_at: expectedUpdatedAt || 0 },
  });
}
