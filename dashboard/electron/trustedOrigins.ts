import { app } from 'electron';
import {
  normalizeOrigin,
  readCanonicalUiUrl,
  readUiPreviewOrigin,
  stripSlash,
} from './canonical';

type ReadStoredKey = (key: string) => string | null;

let readStoredKeyImpl: ReadStoredKey | null = null;

function readStoredKey(key: string): string | null {
  if (readStoredKeyImpl) return readStoredKeyImpl(key);
  const { readStoredKey: read } = require('./ipc/store') as typeof import('./ipc/store');
  return read(key);
}

export function setReadStoredKeyForTests(fn: ReadStoredKey | null) {
  readStoredKeyImpl = fn;
}

let trustedOrigins = new Set<string>();
let devServerUrl = '';
let allowBundledAppOrigin = false;

export function setDevServerUrl(url: string) {
  devServerUrl = stripSlash(url || '');
}

export function setAllowBundledAppOrigin(allowed: boolean) {
  allowBundledAppOrigin = allowed;
}

export function refreshTrustedOrigins() {
  const origins = new Set<string>();

  const canonical = normalizeOrigin(readCanonicalUiUrl());
  if (canonical) origins.add(canonical);

  const preview = readUiPreviewOrigin();
  if (preview) origins.add(preview);

  const dashboard = stripSlash(readStoredKey('dashboardUrl') || '');
  const dashOrigin = normalizeOrigin(dashboard);
  if (dashOrigin) origins.add(dashOrigin);

  const server = stripSlash(readStoredKey('serverUrl') || '');
  const apiOrigin = normalizeOrigin(server.includes('://') ? server : server ? `https://${server}` : '');
  if (apiOrigin) origins.add(apiOrigin);

  trustedOrigins = origins;
  return trustedOrigins;
}

export function getTrustedOrigins() {
  if (trustedOrigins.size === 0) refreshTrustedOrigins();
  return trustedOrigins;
}

function senderUrl(event: { senderFrame?: { url?: string } | null; sender: { getURL?: () => string } }) {
  const fromFrame = event.senderFrame?.url;
  if (fromFrame) return fromFrame;
  try {
    return event.sender.getURL?.() || '';
  } catch {
    return '';
  }
}

export function isTrustedRendererUrl(url: string) {
  if (!url) return false;
  if (url.startsWith('oday://offline')) return true;
  if (url.startsWith('oday://') && allowBundledAppOrigin) return true;
  if (devServerUrl && url.startsWith(devServerUrl)) return true;
  if (!app.isPackaged && url.startsWith('file://')) return true;
  const origin = normalizeOrigin(url);
  return Boolean(origin && getTrustedOrigins().has(origin));
}

export function assertIpcTrusted(
  event: { senderFrame?: { isMainFrame?: boolean; url?: string } | null; sender: { getURL?: () => string } },
  options: { allowOfflineBridge?: boolean } = {},
) {
  const frame = event.senderFrame;
  if (frame && frame.isMainFrame === false) {
    throw new Error('ipc_untrusted_subframe');
  }
  const url = senderUrl(event);
  if (url.startsWith('oday://offline')) {
    if (!options.allowOfflineBridge) {
      throw new Error('ipc_offline_bridge_denied');
    }
    return;
  }
  if (!isTrustedRendererUrl(url)) {
    throw new Error('ipc_untrusted_origin');
  }
}