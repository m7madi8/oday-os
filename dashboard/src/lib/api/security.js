import { api } from './client';

const root = '/api/oday/security';
export const securityApi = {
  availability: () => api(root + '/availability', { auth: false }),
  requestRecovery: (email) => api(root + '/recovery/request', { method: 'POST', auth: false, body: { email } }),
  reset: (body) => api(root + '/recovery/reset', { method: 'POST', auth: false, body }),
  account: () => api(root + '/account'),
  password: (body) => api(root + '/password', { method: 'POST', body }),
  revokeSession: (id) => api(root + '/sessions/revoke', { method: 'POST', body: { id } }),
  startMfa: (body) => api(root + '/mfa/start', { method: 'POST', body }),
  finishMfa: (body) => api(root + '/mfa/finish', { method: 'POST', body }),
  grant: (body) => api(root + '/support/grant', { method: 'POST', body }),
  revokeGrant: () => api(root + '/support/revoke', { method: 'POST' }),
  diagnostics: () => api(root + '/diagnostics'),
  supportData: () => api(root + '/support-data'),
};
