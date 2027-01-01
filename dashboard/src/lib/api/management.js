import { api } from './client';

function idempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `mgmt-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function inspectRecord(entity, id) {
  return api('/api/v1/oday/management/inspect', {
    method: 'POST',
    body: { entity, id },
  });
}

export function actOnRecord(entity, id, action, options = {}) {
  return api('/api/v1/oday/management/act', {
    method: 'POST',
    headers: { 'Idempotency-Key': options.idempotencyKey || idempotencyKey() },
    body: {
      entity,
      id,
      action,
      confirm: true,
      reason: options.reason || undefined,
      expected_updated_at: options.expectedUpdatedAt || undefined,
    },
  });
}

export function listManagementAudits(params = {}) {
  return api('/api/v1/oday/management/audits', {
    query: {
      page: params.page ?? 1,
      per_page: params.per_page ?? 50,
      entity: params.entity || undefined,
      action: params.action || undefined,
      from: params.from || undefined,
      to: params.to || undefined,
    },
  });
}
