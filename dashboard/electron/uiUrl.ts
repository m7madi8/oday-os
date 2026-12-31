import { app, net } from 'electron';
import { readStoredKey } from './ipc/store';
import { normalizeOrigin, readCanonicalUiUrl, stripSlash } from './canonical';
import { getTrustedOrigins, refreshTrustedOrigins } from './trustedOrigins';

function deriveDevDashboardUrl(apiOrigin: string) {
  if (app.isPackaged) return '';
  const raw = stripSlash(String(apiOrigin || '').trim());
  if (!raw) return '';
  try {
    const url = new URL(raw.includes('://') ? raw : `http://${raw}`);
    url.port = '5173';
    url.pathname = '/';
    url.search = '';
    url.hash = '';
    return url.origin;
  } catch {
    return '';
  }
}

export function readConfiguredDashboardUrl() {
  const explicit = stripSlash(readStoredKey('dashboardUrl') || '');
  if (explicit) return explicit;
  if (!app.isPackaged) {
    const server = stripSlash(readStoredKey('serverUrl') || '');
    if (server) return deriveDevDashboardUrl(server);
  }
  return '';
}

export async function probeDashboardUrl(origin: string) {
  const base = stripSlash(origin);
  if (!base) return false;
  try {
    const response = await net.fetch(base, { method: 'GET' });
    return response.ok;
  } catch {
    return false;
  }
}

function isStoredDashboardAllowlisted(url: string) {
  const origin = normalizeOrigin(url);
  if (!origin) return false;
  refreshTrustedOrigins();
  return getTrustedOrigins().has(origin);
}

export async function resolveRemoteDashboardUrl() {
  const candidates: string[] = [];
  const configured = readConfiguredDashboardUrl();
  if (configured && isStoredDashboardAllowlisted(configured)) {
    candidates.push(configured);
  }
  const canonical = stripSlash(readCanonicalUiUrl());
  if (canonical && !candidates.includes(canonical)) {
    candidates.push(canonical);
  }

  for (const candidate of candidates) {
    if (await probeDashboardUrl(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function allowedRemoteOrigins() {
  refreshTrustedOrigins();
  return getTrustedOrigins();
}