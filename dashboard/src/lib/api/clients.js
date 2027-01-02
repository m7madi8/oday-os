import { withRecordVersion } from './recordVersion';
import { api } from './client';

export function listClients(params = {}) {
  return api('/api/v1/clients', {
    query: {
      page: params.page ?? 1,
      per_page: params.per_page ?? 50,
      filter: params.filter,
      status: params.status,
      include: params.include,
    },
  });
}

export function getClient(id) {
  return api(`/api/v1/clients/${id}`, { query: { include: 'contacts' } });
}

export function createClient(body) {
  return api('/api/v1/clients', { method: 'POST', body });
}

export function updateClient(id, body, version) {
  return api(`/api/v1/clients/${id}`, { method: 'PUT', body: withRecordVersion(body, version) });
}
