import { applyPalette, setAppCurrency } from '../theme';
import { fetchOfficeSettings, saveOfficeSettingsApi } from './api/office';
import { getToken, isLocalToken } from './auth/session';
import { BRAND } from '../brand';
import { normalizeDashboardConfig } from './dashboard/clientSpotlight';

export const OFFICE_KEY = 'office-settings';

export const COUNTRY_CODES = [
  { code: '+970', label: 'فلسطين +970' },
  { code: '+962', label: 'الأردن +962' },
  { code: '+966', label: 'السعودية +966' },
  { code: '+971', label: 'الإمارات +971' },
  { code: '+20', label: 'مصر +20' },
  { code: '+1', label: 'الولايات المتحدة +1' },
];

export function createId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** أنواع المشاريع (الخدمات) — تُدار من الإعدادات › أتعاب الخدمات */
export const DEFAULT_PROJECT_SERVICES = [
  { id: 'svc-interior', name: 'interior design', hours: '', rate: '' },
  { id: 'svc-exterior', name: 'exterior design', hours: '', rate: '' },
  { id: 'svc-ai-architect', name: 'Ai architect', hours: '', rate: '' },
  { id: 'svc-architect-dron', name: 'Architect Dron', hours: '', rate: '' },
];

export function projectServiceNames(projectTypes = []) {
  return (Array.isArray(projectTypes) ? projectTypes : [])
    .map((row) => String(row?.name || '').trim())
    .filter(Boolean);
}

export function defaultProjectServicesList() {
  return DEFAULT_PROJECT_SERVICES.map((row) => ({ ...row, id: createId() }));
}

export const DEFAULT_OFFICE_SETTINGS = {
  officeName: BRAND.owner,
  language: 'ar',
  countryCode: '+970',
  phone: '',
  email: '',
  tagline: BRAND.tagline,
  address: '',
  whatsapp: '',
  website: '',
  bankAccount: '',
  bankName: '',
  beneficiary: BRAND.firmAr,
  paymentCurrency: 'ils',
  useSystemLogo: true,
  customLogo: '',
  paletteId: 'graphite-brass',
  projectTypes: defaultProjectServicesList(),
  expenseCategories: [],
  exchangeUsd: '',
  exchangeSecondary: '',
  exchangeUpdatedAt: null,
  exchangeDate: '',
  taxes: {
    vat: { on: false, rate: '16' },
    income: { on: false, rate: '' },
    municipal: { on: false, rate: '' },
    other: { on: false, label: '', rate: '' },
  },
  fiscalYearStart: 1,
  invoicePrefix: 'ع.أ',
  invoiceNext: '1',
  paymentTermsDays: '14',
  dashboard: {
    clientMode: 'latest',
    pinnedClientIds: [],
    clientLimit: 6,
  },
};

function asText(value, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function asList(value) {
  return Array.isArray(value) ? value : [];
}

export function mergeOfficeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const taxes = source.taxes && typeof source.taxes === 'object' ? source.taxes : {};
  return {
    ...DEFAULT_OFFICE_SETTINGS,
    ...source,
    officeName: asText(source.officeName, DEFAULT_OFFICE_SETTINGS.officeName),
    language: source.language === 'en' ? 'en' : 'ar',
    countryCode: asText(source.countryCode, DEFAULT_OFFICE_SETTINGS.countryCode),
    paymentCurrency: ['jod', 'ils', 'usd'].includes(source.paymentCurrency)
      ? source.paymentCurrency
      : 'ils',
    useSystemLogo: source.useSystemLogo !== false,
    customLogo: asText(source.customLogo),
    paletteId: asText(source.paletteId, 'graphite-brass') === 'dark-blueprint'
      ? 'graphite-brass'
      : asText(source.paletteId, 'graphite-brass'),
    projectTypes: (() => {
      const list = asList(source.projectTypes).map((row) => ({
        id: asText(row?.id, createId()),
        name: asText(row?.name),
        hours: asText(row?.hours),
        rate: asText(row?.rate),
      }));
      if (list.length > 0) return list;
      return defaultProjectServicesList();
    })(),
    expenseCategories: asList(source.expenseCategories).map((row) => ({
      id: asText(row?.id, createId()),
      name: asText(row?.name),
    })),
    taxes: {
      vat: { on: Boolean(taxes.vat?.on), rate: asText(taxes.vat?.rate, '16') },
      income: { on: Boolean(taxes.income?.on), rate: asText(taxes.income?.rate) },
      municipal: { on: Boolean(taxes.municipal?.on), rate: asText(taxes.municipal?.rate) },
      other: {
        on: Boolean(taxes.other?.on),
        label: asText(taxes.other?.label),
        rate: asText(taxes.other?.rate),
      },
    },
    fiscalYearStart: Number(source.fiscalYearStart) >= 1 && Number(source.fiscalYearStart) <= 12
      ? Number(source.fiscalYearStart)
      : 1,
    dashboard: normalizeDashboardConfig(source.dashboard),
  };
}

export function applyOfficeAppearance(settings) {
  applyPalette(settings.paletteId);
  setAppCurrency(settings.paymentCurrency);
}

let officeUpdatedAt = 0;

export function getOfficeSettingsUpdatedAt() {
  return officeUpdatedAt;
}

export async function loadOfficeSettings({ strict = false, accept = () => true } = {}) {
  if (isLocalToken(await getToken())) {
    return accept() ? { ...DEFAULT_OFFICE_SETTINGS } : null;
  }
  try {
    const res = await fetchOfficeSettings();
    if (!res?.settings) throw new Error('تعذر تحميل إعدادات المكتب');
    // A delayed read must not change the optimistic version of an unsaved edit.
    if (!accept()) return null;
    officeUpdatedAt = Number(res.updated_at) || 0;
    return mergeOfficeSettings(res.settings);
  } catch (error) {
    if (strict) throw error;
  }
  return accept() ? { ...DEFAULT_OFFICE_SETTINGS } : null;
}

export async function saveOfficeSettings(settings) {
  if (isLocalToken(await getToken())) return;
  const saved = await saveOfficeSettingsApi(settings, officeUpdatedAt);
  officeUpdatedAt = Number(saved?.updated_at) || officeUpdatedAt;
  return saved;
}
