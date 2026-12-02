import { getDesktop, isDesktop } from './desktop';

let runtimeServerUrl = '';

export function normalizeServerUrl(value) {
  const trimmed = String(value || '').trim().replace(/\/$/, '');
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed.includes('://') ? trimmed : `http://${trimmed}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.origin;
  } catch {
    return '';
  }
}

export function setRuntimeServerUrl(value) {
  runtimeServerUrl = normalizeServerUrl(value);
  return runtimeServerUrl;
}

export function getRuntimeServerUrl() {
  return runtimeServerUrl;
}

function buildWebApiRoot() {
  const explicit = String(import.meta.env.VITE_ODAY_API_URL || '').trim().replace(/\/$/, '');
  if (explicit) return explicit;
  if (import.meta.env.DEV) {
    return String(import.meta.env.VITE_ODAY_LARAVEL || 'http://127.0.0.1:8000').trim().replace(/\/$/, '');
  }
  return '';
}

export function getApiRoot() {
  if (isDesktop()) return runtimeServerUrl;
  return buildWebApiRoot();
}

export function isApiConfigured() {
  return Boolean(getApiRoot());
}

export function apiConfigurationError() {
  if (isDesktop()) {
    return 'تعذر الاتصال بالخادم. أدخل عنوان خادم Laravel الصحيح في شاشة الدخول.';
  }
  if (!buildWebApiRoot()) {
    return 'لم يُضبط عنوان خادم ODAY (VITE_ODAY_API_URL). المزامنة مع قاعدة البيانات غير متاحة حتى يضبط مسؤول النشر عنوان Laravel.';
  }
  return 'تعذر الاتصال بخادم ODAY. تحقق من العنوان ومن أن Laravel يعمل.';
}

export async function loadStoredServerUrl() {
  const bridge = getDesktop();
  if (!isDesktop() || !bridge?.store) return '';
  const stored = await bridge.store.get('serverUrl');
  const buildDefault = String(import.meta.env.VITE_ODAY_API_URL || '').replace(/\/$/, '');
  const next = setRuntimeServerUrl(stored || buildDefault || '');
  if (!stored && buildDefault) {
    await bridge.store.set('serverUrl', buildDefault);
  }
  await bridge.updates?.syncServer?.();
  return next;
}

export async function persistServerUrl(value) {
  const next = setRuntimeServerUrl(value);
  const bridge = getDesktop();
  if (isDesktop() && bridge?.store) {
    if (next) await bridge.store.set('serverUrl', next);
    else await bridge.store.delete('serverUrl');
    await bridge.updates?.syncServer?.();
    await bridge.ui?.reload?.();
  }
  return next;
}
